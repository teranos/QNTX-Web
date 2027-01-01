/**
 * 「[Opus 5.6] Pictures — what the node holds, to go through.」
 */

// "in my mind i expect to see the actual picture."
//
// "On mobile it would also be nice to be able to go through them on QNTX-App. So you're like swiping left and right, two
// circle buttons could represent the respective meanings ios already uses, with delete being a soft delete, server keeps what it has"

// 「[Opus 5.6] The pictures and the whole screen they are gone through on are media-assets' (picturesFrom); this is the host:」
// 「[Opus 5.6] which there are, their bytes, the share sheet, and the line that says one is deleted. No file is ever deleted here:」
// 「[Opus 5.6] a deleted picture is one whose last line says so, and another line puts it back.」

import type { Element } from '@teranos/elements';
import { sizeText } from '@teranos/elements';
import { picturesFrom, type Picture } from 'media-assets';
import type { Needs } from './audience';
import { pictureBytes } from './api/pictures';
import { apiJson } from './client/http';
import { jsonBody } from './http-utils';
import { said } from './element-parts';
import { log, SEG } from './logger';
import { Picture as PictureSymbol } from './sym';

export const ELEMENT_ID = 'pictures-element';
export const needs: Needs = ['/api/files/', '/api/attestations'];

/** The most the node lists at once, and the most lines it gives. */
const HELD_PATH = '/api/files/?limit=200';
const LINES = '/api/attestations';
/** What the lines are of. */
const OF = 'pictures';

export const DELETED = 'deleted';
export const RESTORED = 'restored';

/** One asset the node holds, as GET /api/files/ gives it. */
export interface HeldPicture {
    /** The name its bytes have, sha256:<hex> (ADR-058). */
    asset: string;
    filename: string;
    file_type: string;
    /** What was seen in it, and by whom; null where nobody looked. */
    readings: { by: string; said: string; read_at: string }[] | null;
}

/** What of an attestation says whether a picture is deleted. */
export interface PictureLine {
    subjects: string[];
    predicates: string[];
}

/** What is on it, in words: what was seen in it last, or what its file is called. */
function describe(held: HeldPicture): string {
    const [last] = [...(held.readings ?? [])].sort((a, b) => Date.parse(b.read_at) - Date.parse(a.read_at));
    return last?.said || held.filename;
}

/** Those that are shown and those that are deleted, each in the node's order. The lines are newest first: a picture's first one stands. */
export function picturesOf(held: readonly HeldPicture[], lines: readonly PictureLine[]): { here: Picture[]; deleted: Picture[] } {
    const stands = new Map<string, string>();
    for (const line of lines) {
        for (const asset of line.subjects) if (!stands.has(asset)) stands.set(asset, line.predicates[0] ?? '');
    }
    const here: Picture[] = [];
    const deleted: Picture[] = [];
    for (const one of held) {
        if (!one.file_type.startsWith('image/')) continue;
        (stands.get(one.asset) === DELETED ? deleted : here).push({ url: one.asset, description: describe(one) });
    }
    return { here, deleted };
}

/** The bytes as the file they came as. */
export function fileOf(held: HeldPicture, bytes: Blob): File {
    return new File([bytes], held.filename, { type: bytes.type || held.file_type });
}

/** The phone's own share sheet; where there is none, the file is saved. */
export async function sharePicture(file: File, by: Pick<Navigator, 'share' | 'canShare'> = navigator): Promise<void> {
    if (by.canShare?.({ files: [file] })) {
        try {
            await by.share({ files: [file] });
        } catch (err) {
            // 「[Opus 5.6] The sheet put away without a choice.」
            if ((err as Error).name !== 'AbortError') throw err;
        }
        return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Says of one picture that it is deleted, or put back. Written, or thrown in the node's words. */
async function say(asset: string, predicate: string): Promise<void> {
    await apiJson(LINES, jsonBody('POST', { subjects: [asset], predicates: [predicate], contexts: [OF], source: ELEMENT_ID }));
}

/** Exported for tests: the pictures, and what reads them from the node. */
export function pictureRoll(): { body: HTMLElement; load: () => Promise<void> } {
    const body = document.createElement('div');
    body.className = 'pictures-element';
    Object.assign(body.style, { display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px' });
    sizeText(body, 'md');

    let held: HeldPicture[] = [];
    let lines: PictureLine[] = [];
    const none = said('This node holds no pictures.');
    const gone = document.createElement('section');
    const named = document.createElement('h3');
    named.textContent = 'Deleted';
    named.style.margin = '0 0 8px';
    sizeText(named, 'md');
    const show = () => {
        const { here, deleted } = picturesOf(held, lines);
        shown.say(here);
        away.say(deleted);
        none.hidden = here.length + deleted.length > 0;
        gone.hidden = deleted.length === 0;
    };
    const saying = (predicate: string) => async (picture: Picture) => {
        await say(picture.url, predicate);
        lines = [{ subjects: [picture.url], predicates: [predicate] }, ...lines];
        show();
    };
    const images = { get: pictureBytes };
    const shares = (picture: Picture, brought: Blob | string) => {
        const one = held.find((each) => each.asset === picture.url);
        // 「[Opus 5.6] Asked for in the press itself: a phone opens its share sheet for nothing later.」
        return one && brought instanceof Blob ? sharePicture(fileOf(one, brought)) : undefined;
    };
    const shown = picturesFrom({ id: 'pictures', pictures: [], images, shares, deletes: saying(DELETED) });
    const away = picturesFrom({ id: 'pictures-deleted', pictures: [], images, restores: saying(RESTORED) });
    none.hidden = true;
    gone.hidden = true;
    gone.append(named, away.element);
    body.append(none, shown.element, gone);

    return {
        body,
        async load() {
            [held, lines] = await Promise.all([
                apiJson<HeldPicture[]>(HELD_PATH),
                apiJson<PictureLine[]>(`${LINES}?predicate=${DELETED},${RESTORED}&context=${OF}&limit=1000`),
            ]);
            show();
        },
    };
}

/** The pictures the node holds, on the whole screen once pressed. */
export function createPicturesElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Pictures',
        symbol: PictureSymbol,
        renderContent: () => {
            const { body, load } = pictureRoll();
            load().catch((err: unknown) => {
                const why = err instanceof Error ? err.message : String(err);
                log.error(SEG.UI, 'The pictures were not read:', why);
                const wrong = document.createElement('div');
                wrong.className = 'element-error';
                wrong.textContent = why;
                body.prepend(wrong);
            });
            return body;
        },
    };
}
