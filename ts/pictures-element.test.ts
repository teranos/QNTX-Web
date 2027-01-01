/**
 * 「[Opus 5.6] Pictures — what the node holds, gone through on the whole screen (pictures-element.ts).」
 *
 * "with delete being a soft delete, server keeps what it has"
 *
 * 「[Opus 5.6] Personas:」
 * 「[Opus 5.6] - Tim: Happy path — the node's pictures, newest first; one deleted, one put back」
 * 「[Opus 5.6] - Spike: Edge cases — a film is no picture; a line that was not written deletes nothing; sharing let go of」
 * 「[Opus 5.6] - Jenny: Complex scenarios — deleted, put back and deleted again: the last line stands」
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { DELETED, RESTORED, fileOf, pictureRoll, picturesOf, sharePicture, type HeldPicture, type PictureLine } from './pictures-element';

const PIER = `sha256:${'a1'.repeat(32)}`;
const SHED = `sha256:${'b2'.repeat(32)}`;
const GATE = `sha256:${'c3'.repeat(32)}`;
const held = (asset: string, filename: string, more: Partial<HeldPicture> = {}): HeldPicture => ({ asset, filename, file_type: 'image/png', readings: null, ...more });
const HOLDS = [held(PIER, 'pier.png'), held(SHED, 'shed.png'), held(GATE, 'gate.png')];
const line = (asset: string, predicate: string): PictureLine => ({ subjects: [asset], predicates: [predicate] });
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

let asked: { path: string; method: string; body: unknown }[];
let lines: PictureLine[];
let refuses: boolean;
let holds: HeldPicture[];
const fetchWas = globalThis.fetch;
const backendWas = (window as { __BACKEND_URL__?: string }).__BACKEND_URL__;
beforeEach(() => {
    asked = [];
    lines = [];
    refuses = false;
    holds = HOLDS;
    (window as { __BACKEND_URL__?: string }).__BACKEND_URL__ = 'http://node.test';
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
        const method = init?.method ?? 'GET';
        asked.push({ path: url.pathname + url.search, method, body: init?.body ? JSON.parse(init.body as string) : undefined });
        if (url.pathname === '/api/files/') return Response.json(holds);
        if (url.pathname === '/api/attestations' && method === 'GET') return Response.json(lines);
        if (url.pathname === '/api/attestations') {
            if (refuses) return Response.json({ error: 'the store is read only' }, { status: 403 });
            lines = [asked.at(-1)!.body as PictureLine, ...lines];
            return Response.json({ id: 'AS-1', status: 'created' }, { status: 201 });
        }
        return new Response(new Blob(['x'], { type: 'image/png' }));
    }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = fetchWas; (window as { __BACKEND_URL__?: string }).__BACKEND_URL__ = backendWas; document.body.replaceChildren(); });

const urls = (of: readonly { url: string }[]) => of.map((one) => one.url);
const places = (body: HTMLElement, group: string) => Array.from(body.querySelectorAll<HTMLElement>(`[data-pictures="${group}"] > [data-pictures-place]`));

describe('Tim: what the node holds', () => {
    test('each picture is there under the name of its bytes, in the order the node gives them', () => {
        const { here, deleted } = picturesOf(HOLDS, []);
        expect(urls(here)).toEqual([PIER, SHED, GATE]);
        expect(deleted).toEqual([]);
    });

    test('what a reader saw in it is what it is of; unread, it is its file name', () => {
        const read = held(PIER, 'IMG_0001.png', { readings: [
            { by: 'gaze', said: 'A pier in the rain', read_at: '2026-12-02T10:00:00Z' },
            { by: 'gaze', said: 'Something grey', read_at: '2026-12-01T10:00:00Z' },
        ] });
        const { here } = picturesOf([read, held(SHED, 'shed.png')], []);
        expect(here.map((one) => one.description)).toEqual(['A pier in the rain', 'shed.png']);
    });

    test('the element asks the node, and shows them', async () => {
        const { body, load } = pictureRoll();
        document.body.append(body);
        await load();
        expect(places(body, 'pictures')).toHaveLength(3);
        expect(asked.map((one) => one.path)).toContain('/api/files/?limit=200');
        body.remove();
    });

    test('deleted, a line says so, and the file is left alone', async () => {
        const { body, load } = pictureRoll();
        document.body.append(body);
        await load();
        places(body, 'pictures')[1]!.click();
        await settled();
        document.querySelector<HTMLButtonElement>('[data-press="pictures-delete"]')!.click();
        await settled();
        expect(lines).toEqual([{ subjects: [SHED], predicates: [DELETED], contexts: ['pictures'], source: 'pictures-element' } as PictureLine]);
        expect(asked.some((one) => one.method === 'DELETE')).toBe(false);
        expect(places(body, 'pictures')).toHaveLength(2);
        expect(places(body, 'pictures-deleted')).toHaveLength(1);
    });

    test('put back, a line says that, and it is where it was', async () => {
        lines = [line(SHED, DELETED)];
        const { body, load } = pictureRoll();
        document.body.append(body);
        await load();
        expect(places(body, 'pictures')).toHaveLength(2);
        places(body, 'pictures-deleted')[0]!.click();
        await settled();
        document.querySelector<HTMLButtonElement>('[data-press="pictures-deleted-restore"]')!.click();
        await settled();
        expect(lines[0]!.predicates).toEqual([RESTORED]);
        expect(places(body, 'pictures').map((one) => one.getAttribute('aria-label'))).toEqual(['pier.png', 'shed.png', 'gate.png']);
        expect(places(body, 'pictures-deleted')).toHaveLength(0);
    });
});

describe('Spike: less than that', () => {
    test('a film the node holds is no picture', () => {
        expect(urls(picturesOf([held(PIER, 'pier.mov', { file_type: 'video/quicktime' }), held(SHED, 'shed.png')], []).here)).toEqual([SHED]);
    });

    test('a line that was not written deletes nothing, and why is said by the circle', async () => {
        refuses = true;
        const { body, load } = pictureRoll();
        document.body.append(body);
        await load();
        places(body, 'pictures')[0]!.click();
        await settled();
        document.querySelector<HTMLButtonElement>('[data-press="pictures-delete"]')!.click();
        await settled();
        expect(document.querySelector('[data-pictures-screen]')!.textContent).toContain('read only');
        expect(places(body, 'pictures')).toHaveLength(3);
        document.querySelector<HTMLButtonElement>('[data-press="pictures-out"]')!.click();
    });

    test('a node that holds none says so', async () => {
        holds = [];
        const { body, load } = pictureRoll();
        document.body.append(body);
        await load();
        expect(body.textContent).toContain('This node holds no pictures');
    });

    test('a share sheet a person puts away is no failure, and any other is', async () => {
        const to = (error: Error) => ({ canShare: () => true, share: async () => { throw error; } });
        const file = new File(['x'], 'pier.png', { type: 'image/png' });
        await sharePicture(file, to(Object.assign(new Error('gone'), { name: 'AbortError' })));
        expect(sharePicture(file, to(new Error('no app takes it')))).rejects.toThrow('no app takes it');
    });

    test('what is shared is the file as it is called', () => {
        const file = fileOf(held(PIER, 'pier.png'), new Blob(['x'], { type: 'image/png' }));
        expect([file.name, file.type]).toEqual(['pier.png', 'image/png']);
    });
});

describe('Jenny: said more than once', () => {
    test('the last line of a picture stands, the node giving the newest first', () => {
        const { here, deleted } = picturesOf(HOLDS, [line(PIER, DELETED), line(SHED, RESTORED), line(PIER, RESTORED), line(SHED, DELETED), line(PIER, DELETED)]);
        expect(urls(here)).toEqual([SHED, GATE]);
        expect(urls(deleted)).toEqual([PIER]);
    });
});
