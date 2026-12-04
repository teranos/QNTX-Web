/**
 * 「[Opus 5.5] Sacred Error element — what failed, each one whole, in an element of its own.」
 */

// "instead we should not want  it to be owned by the ground element all the way at the bottom, but by its own element"
// "and ground at the bottom can simply link to it"

import type { Element } from '@teranos/elements';
import { declareScroller } from '@teranos/elements';
import { openElement } from './sidebar.ts';
import { apiJson } from './client/http';
import { log, SEG } from './logger';
import { SacredError as SacredErrorSym } from './sym';
import { openTranscriptElement, when, type TranscriptRead } from './components/element/transcript-element';
import { core, seam } from './ground-scene';
import { limit, make, placeOf, stratum, walkOf, type Does } from './ground-element';
import { apiError, madeOnce, sacredEntry, type SacredError } from './components/sacred';

export const ELEMENT_ID = 'sacred-error-element';

// 「[Opus 5.5] One failure, as the Sacred Error it is drawn through, and the session it happened in when it happened in one.」
interface Failed {
    error: SacredError;
    session: string;
}

// 「[Opus 5.5] What failed inside the sessions read: an API error that ended a turn, said as」
// 「[Opus 5.5] the API said it, and a rite that halted, with the code it read.」
function errorsIn(reads: TranscriptRead[]): Failed[] {
    const found: Failed[] = [];
    for (const read of reads) {
        const context = {
            surface: `session ${read.session.substring(0, 8)}`,
            region: [walkOf(read), placeOf(read).place].filter(Boolean).join(' · ') || undefined,
        };
        for (const turn of read.turns) {
            if (turn.speaker === 'error') {
                found.push({ session: read.session, error: apiError(turn.of, turn.at, turn.text, context) });
                continue;
            }
            const said = turn.text.split(' ');
            if (turn.speaker !== 'rite' || said[1] !== 'halt') continue;
            found.push({
                session: read.session,
                error: madeOnce(turn.of, { severity: 'error', context, title: `rite ${said[0]} halted`, why: said.length > 2 ? `code ${said[2]}` : '' }),
            });
        }
    }
    return found;
}

// 「[Opus 5.5] What failed on the node's side of Ground: ci.watch itself, and a push or a」
// 「[Opus 5.5] run it concluded unwell, with each workflow that did not succeed.」
function errorsOf(done: Does): Failed[] {
    const failed = done.failed.map(failure => ({
        session: '',
        error: madeOnce(`failed:${failure.execution_id}:${failure.at}`, {
            severity: 'error',
            context: { surface: 'QNTX', region: `ci.watch ${failure.execution_id}` },
            title: 'ci.watch failed', why: failure.error,
        }),
    }));
    const unwell = done.news.filter(news => !news.waiting && news.symbol !== '+').map(news => ({
        session: '',
        error: madeOnce(`news:${news.id}`, {
            severity: 'error',
            context: { surface: 'QNTX', region: 'left on the status line' },
            title: `${news.name} ${news.note}`,
            why: (news.workflows ?? [])
                .filter(workflow => workflow.conclusion !== 'success' && workflow.conclusion !== 'skipped')
                .map(workflow => `${workflow.name}: ${workflow.conclusion} ${workflow.url}`).join('\n'),
        }),
    }));
    return [...failed, ...unwell];
}

// 「[Opus 5.5] One failure: when it happened, the session to open when it has one, and the」
// 「[Opus 5.5] failure itself through the one render (components/sacred.ts).」
function errorEntry(failed: Failed, onChoose: (session: string) => void): HTMLElement {
    const entry = sacredEntry(failed.error);
    const head = make('div', 'gr-err-when', when(failed.error.at));
    if (failed.session) {
        const open = make('button', 'gr-err-open', `open session ${failed.session.substring(0, 8)}`);
        open.addEventListener('click', () => { onChoose(failed.session); });
        head.appendChild(open);
    }
    entry.prepend(head);
    return entry;
}

/** What the element is handed: what the node does for Ground, and the sessions it read. */
export interface SacredErrors {
    does(answer: Does): void;
    undone(why: string): void;
    read(reads: TranscriptRead[], onChoose: (session: string) => void): void;
}

/** Exported for tests: what failed, drawn into body, newest first. */
export function drawErrors(body: HTMLElement): SacredErrors {
    const fire = stratum('core', 'Errors', 'sacred', seam(13));
    const sacred = make('div', 'gr-sacred');
    const unburnt = make('div', 'tr-said', 'Reading for what failed…');
    fire.body.append(
        sacred,
        unburnt,
        limit('Ground writes its own errors as immediate:exec-result rows, the same row an exec\'s result is, and nothing typed tells one from the other: no transcript reads them. Each also goes to Sentry.'),
        limit('A tool that failed reaches QNTX as PostToolUseFailure, and no transcript reads it. No row here names a severity, so each is drawn as an error.'),
    );
    fire.section.appendChild(core());
    body.replaceChildren(fire.section);

    // 「[Opus 5.5] What the node does for Ground, as it last answered: null is not answered yet, a string is why not.」
    let done: Does | string | null = null;
    let failedInSessions: Failed[] | null = null;
    let choose: (session: string) => void = () => {};
    const burning = new Map<string, HTMLElement>();

    // 「[Opus 5.5] What failed, in the sessions read and on the node's own side, newest」
    // 「[Opus 5.5] first. It is drawn again only when what failed changed.」
    const burn = () => {
        if (failedInSessions === null && done === null) return;
        const onTheNode = done !== null && typeof done !== 'string' ? errorsOf(done) : [];
        const all = [...(failedInSessions ?? []), ...onTheNode].sort((a, b) => Date.parse(b.error.at) - Date.parse(a.error.at));
        unburnt.textContent = all.length === 0 ? 'Nothing read here failed: no API error, no halted rite, no failed run.' : '';
        // 「[Opus 5.5] One failure is one node for as long as it is read: a new read moves it, and builds nothing again.」
        const kept = new Set<string>();
        all.forEach((failed, i) => {
            kept.add(failed.error.id);
            let entry = burning.get(failed.error.id);
            if (!entry) {
                entry = errorEntry(failed, session => { choose(session); });
                burning.set(failed.error.id, entry);
            }
            if (sacred.children[i] !== entry) sacred.insertBefore(entry, sacred.children[i] ?? null);
        });
        for (const [id, entry] of burning) {
            if (kept.has(id)) continue;
            entry.remove();
            burning.delete(id);
        }
    };

    return {
        does: (answer) => {
            done = answer;
            burn();
        },
        undone: (why) => {
            done = why;
            burn();
        },
        read: (reads, onChoose) => {
            failedInSessions = errorsIn(reads);
            choose = onChoose;
            burn();
        },
    };
}

// 「[Opus 5.5] ─── Element ──────────────────────────────────────────────────」

// 「[Opus 5.5] As often as Ground asks the node what it does for Ground.」
const ASK_EVERY_MS = 5000;

// 「[Opus 5.5] One Sacred Error element, so one follower of the node.」
let following: ReturnType<typeof setInterval> | null = null;

function followNode(body: HTMLElement, errors: SacredErrors): void {
    const ask = () => {
        apiJson<Does>('/am/ground')
            .then(answer => errors.does(answer))
            .catch((err: unknown) => {
                log.warn(SEG.UI, '[SacredErrorElement] the node did not say what it does for Ground', err);
                errors.undone(err instanceof Error ? err.message : String(err));
            });
    };
    if (following !== null) clearInterval(following);
    ask();
    following = setInterval(() => { if (body.isConnected && !document.hidden) ask(); }, ASK_EVERY_MS);
}

// 「[Opus 5.5] Who this is for: whoever reaches these (audience.ts).」
export const needs = ['/am/ground', '/api/transcripts'] as const;

export function createSacredErrorElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Sacred Error',
        symbol: SacredErrorSym,
        color: 'var(--sacred-ground)',
        renderContent: () => {
            const body = document.createElement('div');
            body.className = 'ground';
            declareScroller(body);
            const errors = drawErrors(body);
            followNode(body, errors);
            apiJson<{ transcripts: TranscriptRead[] }>('/api/transcripts')
                .then(answer => errors.read(answer.transcripts, openTranscriptElement))
                .catch((err: unknown) => {
                    log.error(SEG.UI, '[SacredErrorElement] the node did not list the sessions Ground recorded', err);
                });
            return body;
        },
    };
}

/** Opens the Sacred Error element. */
export function openSacredErrorElement(): void {
    openElement(ELEMENT_ID);
}
