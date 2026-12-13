/**
 * @jest-environment jsdom
 *
 * Claude element — the Node Agent: said to, and read as the session it continues.
 *
 * Personas: Tim (happy path), Spike (edge cases), Jenny (complex scenarios).
 */

import { describe, test, expect, mock, afterEach } from 'bun:test';
import * as realFiles from './api/files';

// The picture a say carries is sent up through uploadFile, and apiJson answers {} in every test
// (test-setup.ts). mock.module is process-global: this stands in only while a test sets shelved,
// and is the real uploadFile otherwise.
let shelved: ((file: File) => Promise<realFiles.FileUploadResult>) | null = null;
const realUpload = realFiles.uploadFile;
mock.module('./api/files', () => ({ ...realFiles, uploadFile: (file: File) => (shelved ?? realUpload)(file) }));

import { tellElement } from './opened-said';
import { drawClaude, type ClaudeAm, type ClaudeSaid, type LiveEvent, type NodeAgent } from './claude-element';
import type { SessionRead } from './chat';
import { renderContent, tray, type Element } from '@teranos/elements';

const USE_JSDOM = process.env.USE_JSDOM === '1';

const MODES = ['acceptEdits', 'auto', 'bypassPermissions', 'manual', 'dontAsk', 'plan'];

const am: ClaudeAm = {
    did: 'did:key:z6MkqViDuPd5kCy75dWMjEaqwrgQyDCRZhn53yV39ycSaJHB',
    model: 'claude-opus-5-5',
    effort: 'low',
    permission_mode: 'dontAsk',
    permission_modes: MODES,
    allow: ['Bash', 'Read', 'mcp__qntx'],
    session: '',
    answering: false,
    claude_code: '/root/.qntx/claude-code/2.1.289/claude',
    not_ready: '',
};

const SESSION = '2ed899af-e95e-53f2-bf39-e58440f09df4';

const answered: ClaudeSaid = {
    answer: 'Up 3 days.',
    is_error: false,
    subtype: 'success',
    session: SESSION,
    model: 'claude-opus-5-5',
    claude_code: '2.1.289',
    permission_mode: 'dontAsk',
    denied: [],
    cost_usd: 0.05,
    took_ms: 2592,
    unwritten: '',
};

const session: SessionRead = {
    session: SESSION,
    subjects: ['qntx/root-agent'],
    started: '2026-10-05T09:00:00Z',
    ended: '2026-10-05T09:00:04Z',
    folded: 0,
    model: 'claude-opus-5-5',
    effort: '',
    turns: [
        { at: '2026-10-05T09:00:00Z', speaker: 'human', text: 'how long has the box been up?', of: 'p-1' },
        { at: '2026-10-05T09:00:02Z', speaker: 'tool', text: 'uptime', of: 't-2' },
        { at: '2026-10-05T09:00:04Z', speaker: 'assistant', text: 'Up 3 days.', of: 's-3' },
    ],
};

// A node standing in for the one the element asks, keeping what it was sent.
function node(over: Partial<NodeAgent> = {}, is: ClaudeAm = am): NodeAgent & { sent: Array<[string, string]> } {
    const sent: Array<[string, string]> = [];
    return {
        sent,
        am: () => Promise.resolve(is),
        say: (says, mode) => { sent.push([says, mode]); return Promise.resolve(answered); },
        read: () => Promise.resolve(session),
        ...over,
    };
}

// Everything already settled has been drawn.
async function settled(): Promise<void> {
    for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0));
}

// The chat drawn in an element, as a panel holds it: its field is the package's input field there (declareSay).
let elements = 0;
// What a test put on the page leaves it with the test: the package keeps watching what is on the page.
const placed: HTMLElement[] = [];
afterEach(() => { for (const element of placed.splice(0)) element.remove(); });
function inElement(): HTMLElement {
    const element = document.createElement('div');
    placed.push(element);
    const body = document.createElement('div');
    const item = { id: `claude-test-${++elements}`, title: 'Node Agent', renderContent: () => body } as unknown as Element;
    document.body.appendChild(element);
    renderContent(element, item, 'test');
    return body;
}

// "Why not do it like anthropic does, where its a combined model+effort pill": the model and the mode, one pill above the field.
const choices = (body: HTMLElement) => body.querySelector<HTMLElement>('[data-choices]');
/** Until the pill is where it was going, open or at rest: nothing of its road is left running into the next test. */
async function still(pill: HTMLElement): Promise<void> {
    for (let i = 0; i < 200 && pill.dataset.pillMoving !== undefined; i++) await new Promise(resolve => setTimeout(resolve, 5));
    if (pill.dataset.pillMoving !== undefined) throw new Error(`${pill.dataset.elementId} is still moving`);
}
/** The pill pressed open, and still. */
async function opened(body: HTMLElement): Promise<HTMLElement> {
    const pill = choices(body)!;
    pill.click();
    await settled();
    await still(pill);
    return pill;
}
/** Let go with Escape, as a person lets it go, and still at rest. */
async function rested(pill: HTMLElement): Promise<void> {
    const view = pill.ownerDocument.defaultView!;
    pill.ownerDocument.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settled();
    await still(pill);
    if (pill.dataset.form !== 'pill') throw new Error(`${pill.dataset.elementId} did not rest: ${pill.dataset.form}`);
}
async function choose(body: HTMLElement, value: string): Promise<void> {
    const pill = await opened(body);
    const option = Array.from(pill.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent === value);
    if (!option) throw new Error(`no option ${value} in ${pill.textContent}`);
    option.click();
    await settled();
    await still(pill);
}
const offered = (body: HTMLElement, name: string): string[] =>
    Array.from(choices(body)!.querySelectorAll<HTMLButtonElement>(`button[data-choice="${name}"]`)).map(b => b.textContent ?? '');

function say(body: HTMLElement, words: string): void {
    body.querySelector<HTMLTextAreaElement>('.claude-says')!.value = words;
    body.querySelector<HTMLButtonElement>('.claude-send')!.click();
}

describe('Claude - Tim', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }

    // Tim: opening it says who answers, before anything is said.
    // "No need to show did key to user"
    test('it says how it runs, and not its did', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node());
        await settled();
        const who = body.querySelector('.claude-who')?.textContent ?? '';
        expect(who).not.toContain('did:key');
        expect(who).toContain('claude-opus-5-5');
        expect(who).toContain('low');
        stop();
    });

    // "would like ability to pick model as well"
    // "Why not do it like anthropic does, where its a combined model+effort pill"
    test('the models the node offers are picked from in the pill, its own chosen, and the one picked is what is said with', async () => {
        const body = inElement();
        const models: string[] = [];
        const stop = drawClaude(body, node({
            say: (_says, _mode, _carried, model) => { models.push(model ?? ''); return Promise.resolve(answered); },
        }, { ...am, models: ['claude-opus-5-5', 'claude-sonnet-5-5'] }));
        await settled();
        expect(choices(body)!.dataset.form).toBe('pill');
        expect(choices(body)!.textContent).toBe('claude-opus-5-5 · permission mode');
        await choose(body, 'claude-sonnet-5-5');
        expect(choices(body)!.textContent).toBe('claude-sonnet-5-5 · permission mode');
        say(body, 'how long has the box been up?');
        await settled();
        expect(models).toEqual(['claude-sonnet-5-5']);
        stop();
    });

    test('a node that offers no models has no model in the pill', async () => {
        const body = inElement();
        const stop = drawClaude(body, node());
        await settled();
        const pill = await opened(body);
        expect(offered(body, 'Model')).toEqual([]);
        expect(offered(body, 'Permission mode').length).toBeGreaterThan(0);
        await rested(pill);
        stop();
    });

    // "Inputfield an element yes, new form, inputfield": what is typed, its presses at its ends, its pills above it.
    test('the field is the package\'s input field: the picture at its start, the say at its end, the pill above it', async () => {
        const body = inElement();
        const stop = drawClaude(body, node());
        await settled();
        const box = body.querySelector<HTMLElement>('[data-say-box]')!;
        expect(box.dataset.form).toBe('inputfield');
        const inside = Array.from(box.children);
        expect(inside[0]!.getAttribute('aria-label')).toBe('Picture');
        expect(inside[1]!.classList.contains('claude-says')).toBe(true);
        expect(inside[2]!.getAttribute('aria-label')).toBe('Say');
        const strip = box.previousElementSibling as HTMLElement;
        expect(strip.dataset.sayPills).toBe('');
        expect(strip.contains(choices(body))).toBe(true);
        stop();
    });

    // "Replace + with a small paperclip like telegram does"
    // "the send button should be the pulse symbol, not an up arrow"
    test('the picture is a paperclip and the say is ꩜, drawn', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node());
        await settled();
        const attach = body.querySelector<HTMLButtonElement>('.claude-attach')!;
        const send = body.querySelector<HTMLButtonElement>('.claude-send')!;
        expect(attach.querySelector('svg')!.dataset.glyph).toBe('paperclip');
        expect(send.querySelector('svg')!.dataset.glyph).toBe('꩜');
        expect(attach.textContent).toBe('');
        stop();
    });

    // "make sure we only use titlebar, so red part should not exist"
    test('nothing heads the chat, and who answers is hidden once it answered', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node());
        await settled();
        expect(body.querySelector('.claude-head')).toBeNull();
        expect(body.querySelector<HTMLElement>('.claude-who')!.hidden).toBe(true);
        stop();
    });

    // "make sure --permission-mode is configurable in the Claude Element"
    // "claude element 'dontask' doesnt make sense there"
    test('every permission mode but dontAsk is offered', async () => {
        const body = inElement();
        const stop = drawClaude(body, node());
        await settled();
        const pill = await opened(body);
        // The modes, and the "permission mode" that stands for the node's own (Spike).
        expect(offered(body, 'Permission mode')).toEqual(['permission mode', ...MODES.filter(m => m !== 'dontAsk')]);
        await rested(pill);
        stop();
    });

    // Tim: what he says is sent in the mode he chose, and the session is drawn when it answers.
    test('what is said is sent in the mode chosen, and its session is read', async () => {
        const body = inElement();
        const asked = node();
        const stop = drawClaude(body, asked);
        await settled();
        await choose(body, 'plan');
        say(body, 'how long has the box been up?');
        await settled();

        expect(asked.sent).toEqual([['how long has the box been up?', 'plan']]);
        const rows = [...body.querySelectorAll('.chat-row')].map(t => t.textContent?.trim());
        expect(rows).toEqual(['last talked Oct 5 09:00', 'how long has the box been up?', '$ uptime', 'Up 3 days.']);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('');
        stop();
    });

    // Tim: tomorrow it is the same session, drawn on opening.
    test('a session it continues is drawn on opening', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        expect(body.querySelectorAll('.chat-row')).toHaveLength(4);
        stop();
    });
});

describe('Claude - Spike', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }

    // "The two red X indicates inefficient use of space": the node runs dontAsk, which is not
    // offered, and the choice showed nothing at all.
    test('a node running in a mode not offered: the choice says what it is, and sends none', async () => {
        const body = inElement();
        const asked = node();
        const stop = drawClaude(body, asked);
        await settled();
        expect(choices(body)!.textContent).toBe('permission mode');
        say(body, 'how long has the box been up?');
        await settled();
        expect(asked.sent).toEqual([['how long has the box been up?', '']]);
        stop();
    });

    // Pi: no mode and no model to choose, so no pill.
    test('a harness with nothing to choose has no pill', async () => {
        const body = inElement();
        const stop = drawClaude(body, node({}, { ...am, permission_modes: [] }));
        await settled();
        expect(choices(body)).toBeNull();
        expect(body.querySelector('[data-say-box]')).not.toBeNull();
        stop();
    });

    // Spike: nothing typed is nothing said.
    test('an empty box sends nothing', async () => {
        const body = document.createElement('div');
        const asked = node();
        const stop = drawClaude(body, asked);
        await settled();
        say(body, '   ');
        await settled();
        expect(asked.sent).toEqual([]);
        stop();
    });

    // Spike: a refusal is said in the words it came in, and what he typed is still there.
    test('a refusal is drawn, and the words are kept', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({
            say: () => Promise.reject(new Error('/api/agent/say: HTTP 500 Claude Code did not answer: exit status 1')),
        }));
        await settled();
        say(body, 'install htop');
        await settled();
        // Through the one render an error has, which holds what it was handed.
        const drawn = body.querySelector<HTMLElement & { error: { title: string; why: string } | null }>('.claude-failed sacred-error');
        expect(`${drawn?.error?.title}: ${drawn?.error?.why}`).toContain('Claude Code did not answer: exit status 1');
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('install htop');
        expect(body.querySelector<HTMLButtonElement>('.claude-send')!.disabled).toBe(false);
        stop();
    });

    // "The way that we do this error message is weird if we can still message": the phone lost the say's
    // connection (WebKit: TypeError "Load failed") while the node went on with the turn. No answer came back,
    // which is not a refusal: what the node says of the turn decides.
    const dropped = () => Promise.reject(new TypeError('Load failed'));
    const failedShown = (body: HTMLElement) => body.querySelector('.claude-failed sacred-error') !== null;

    test('a dropped connection while the node still answers is no failure: the words stay said, and the turn is followed', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({ say: dropped }, { ...am, answering: true }), 1);
        await settled();
        say(body, 'Please own 1808, 1809 and 1810');
        await settled();
        expect(failedShown(body)).toBe(false);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('');
        expect(body.querySelectorAll('.chat-waiting').length).toBe(0);
        stop();
    });

    test('a dropped connection for words the node already has in its session is no failure', async () => {
        const body = document.createElement('div');
        const had: SessionRead = { ...session, turns: [...session.turns, { at: '2026-10-05T09:01:00Z', speaker: 'human', text: 'install htop', of: 'p-4' }] };
        let said = false;
        const stop = drawClaude(body, node({ say: () => { said = true; return dropped(); }, read: () => Promise.resolve(said ? had : session) }));
        await settled();
        say(body, 'install htop');
        await settled();
        expect(failedShown(body)).toBe(false);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('');
        stop();
    });

    test('a dropped connection for words the node never had is a refusal: drawn, and the words kept', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({ say: dropped }));
        await settled();
        say(body, 'install htop');
        await settled();
        expect(failedShown(body)).toBe(true);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('install htop');
        stop();
    });

    // The same words said again, and lost on the way: the session's last words are the earlier saying of them, no new one.
    test('a dropped connection for words said before, and not again, is a refusal', async () => {
        const body = document.createElement('div');
        const before: SessionRead = { ...session, turns: [...session.turns, { at: '2026-10-05T09:01:00Z', speaker: 'human', text: 'continue', of: 'p-4' }] };
        const stop = drawClaude(body, node({ say: dropped, read: () => Promise.resolve(before) }, { ...am, session: SESSION }));
        await settled();
        say(body, 'continue');
        await settled();
        expect(failedShown(body)).toBe(true);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('continue');
        stop();
    });

    // Stopped, the session is read before what waits is said: the next say counts from the turn the node kept.
    // Where it cannot be read (no session yet, or the read fails), the count is not known, and a dropped say is refused.
    const stoppedThenDropped = async (opened: ClaudeAm, reads: (recorded: boolean) => Promise<SessionRead | undefined>) => {
        const body = document.createElement('div');
        let recorded = false;
        let says = 0;
        let stopFirst: (err: Error) => void = () => {};
        const stop = drawClaude(body, node({
            say: () => {
                if (++says > 1) return dropped();
                recorded = true;
                return new Promise<ClaudeSaid>((_, reject) => { stopFirst = reject; });
            },
            stop: () => { stopFirst(new Error('stopped')); return Promise.resolve({ ...am, answering: false }); },
            read: () => reads(recorded),
            // Drawn as it goes, the session is not read while the turn is followed: only once it ended.
            live: () => () => {},
        }, opened), 1);
        await settled();
        say(body, 'continue');
        await settled();
        say(body, 'continue');
        await settled();
        body.querySelector<HTMLButtonElement>('.claude-send')!.click();
        for (let tries = 0; says < 2 && tries < 50; tries++) await settled();
        await settled();
        expect(says).toBe(2);
        expect(failedShown(body)).toBe(true);
        stop();
    };
    const kept: SessionRead = { ...session, turns: [...session.turns, { at: '2026-10-05T09:01:00Z', speaker: 'human', text: 'continue', of: 'p-4' }] };

    test('the same words waiting behind a stopped turn, dropped and never had, are a refusal', () =>
        stoppedThenDropped({ ...am, session: SESSION }, recorded => Promise.resolve(recorded ? kept : session)));

    test('in a new chat, the same words waiting behind a first turn stopped, dropped and never had, are a refusal', () =>
        stoppedThenDropped(am, () => Promise.resolve({ ...session, turns: [{ at: '2026-10-05T09:01:00Z', speaker: 'human', text: 'continue', of: 'p-1' }] })));

    test('the same words waiting behind a stopped turn whose session could not be read, dropped, are a refusal', () => {
        // The read after the stop fails; the one asked after the dropped say answers.
        let afterStop = 0;
        return stoppedThenDropped({ ...am, session: SESSION }, recorded =>
            !recorded ? Promise.resolve(session)
            : ++afterStop === 1 ? Promise.reject(new Error('/api/agent/session: HTTP 502'))
            : Promise.resolve(kept));
    });

    // A read asked before the stop says nothing of the turn stopped: landing after it, it is no count to go by.
    test('a read from before the stop, landing after it, gives the next say no count: dropped, it is a refusal', async () => {
        const body = document.createElement('div');
        let phase: 'open' | 'hold' | 'fail' | 'kept' = 'open';
        const held: Array<(read: SessionRead) => void> = [];
        let says = 0;
        let stopFirst: (err: Error) => void = () => {};
        const stop = drawClaude(body, node({
            say: () => {
                if (++says > 1) return dropped();
                phase = 'hold';
                return new Promise<ClaudeSaid>((_, reject) => { stopFirst = reject; });
            },
            stop: () => { phase = 'fail'; stopFirst(new Error('stopped')); return Promise.resolve({ ...am, answering: false }); },
            read: () => {
                if (phase === 'open') return Promise.resolve(session);
                if (phase === 'hold') return new Promise<SessionRead>(resolve => { held.push(resolve); });
                if (phase === 'fail') {
                    // The read after the stop fails; the reads asked before it land now, with the session as it was.
                    phase = 'kept';
                    for (const resolve of held.splice(0)) resolve(session);
                    return Promise.reject(new Error('/api/agent/session: HTTP 502'));
                }
                return Promise.resolve(kept);
            },
        }, { ...am, session: SESSION }), 1);
        await settled();
        say(body, 'continue');
        await settled();
        say(body, 'continue');
        await settled();
        expect(held.length).toBeGreaterThan(0);
        body.querySelector<HTMLButtonElement>('.claude-send')!.click();
        for (let tries = 0; says < 2 && tries < 50; tries++) await settled();
        await settled();
        expect(says).toBe(2);
        expect(failedShown(body)).toBe(true);
        stop();
    });

    // A picture whose upload dropped never reached the say: the node cannot have the words, whatever it is doing.
    test('a dropped connection while the picture goes up is a refusal, even while the node answers', async () => {
        const body = document.createElement('div');
        const sent: string[] = [];
        shelved = () => Promise.reject(new TypeError('Load failed'));
        try {
            const stop = drawClaude(body, node({ say: (says) => { sent.push(says); return Promise.resolve(answered); } }, { ...am, answering: true }), 1);
            await settled();
            const pick = body.querySelector<HTMLInputElement>('.claude-pick')!;
            Object.defineProperty(pick, 'files', { value: [new Blob(['shot'], { type: 'image/png' })], configurable: true });
            pick.dispatchEvent(new Event('change'));
            say(body, 'look at this');
            await settled();
            expect(sent).toEqual([]);
            expect(failedShown(body)).toBe(true);
            expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('look at this');
            stop();
        } finally { shelved = null; }
    });

    // Stopped while the picture went up, and the upload then failed: nothing was said, so nothing is let go.
    test('a picture whose upload fails after a stop is a refusal: the words are kept', async () => {
        const body = document.createElement('div');
        const sent: string[] = [];
        let fail: (err: Error) => void = () => {};
        shelved = () => new Promise<realFiles.FileUploadResult>((_, reject) => { fail = reject; });
        try {
            const stop = drawClaude(body, node({
                say: (says) => { sent.push(says); return Promise.resolve(answered); },
                stop: () => Promise.resolve({ ...am, answering: false }),
            }), 1);
            await settled();
            const pick = body.querySelector<HTMLInputElement>('.claude-pick')!;
            Object.defineProperty(pick, 'files', { value: [new Blob(['shot'], { type: 'image/png' })], configurable: true });
            pick.dispatchEvent(new Event('change'));
            say(body, 'look at this');
            await settled();
            body.querySelector<HTMLButtonElement>('.claude-send')!.click();
            await settled();
            fail(new TypeError('Load failed'));
            await settled();
            expect(sent).toEqual([]);
            expect(failedShown(body)).toBe(true);
            expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('look at this');
            stop();
        } finally { shelved = null; }
    });

    // The followed turn is still a turn going: what is said meanwhile waits behind it, and is said once it ended.
    test('words said while a dropped turn is followed wait behind it, and are said when it ends', async () => {
        const body = document.createElement('div');
        let answering = true;
        const sent: string[] = [];
        const stop = drawClaude(body, node({
            am: () => Promise.resolve({ ...am, answering }),
            say: (says) => { sent.push(says); return sent.length === 1 ? dropped() : Promise.resolve(answered); },
        }), 1);
        await settled();
        say(body, 'first');
        await settled();
        say(body, 'second');
        await settled();
        expect(sent).toEqual(['first']);
        expect(Array.from(body.querySelectorAll('.chat-waiting')).map(r => r.querySelector('.chat-text')?.textContent)).toEqual(['second']);
        answering = false;
        for (let tries = 0; sent.length < 2 && tries < 50; tries++) await settled();
        expect(sent).toEqual(['first', 'second']);
        stop();
    });

    // A poll asked before the dropped say was taken as the node's says nothing of the followed turn.
    test('a poll answered late, from before the turn was followed, does not end it', async () => {
        const body = document.createElement('div');
        let answering = false;
        let holding = false;
        const held: Array<(is: ClaudeAm) => void> = [];
        const sent: string[] = [];
        let drop: (err: Error) => void = () => {};
        const stop = drawClaude(body, node({
            am: () => holding ? new Promise<ClaudeAm>(resolve => { held.push(resolve); }) : Promise.resolve({ ...am, answering }),
            say: (says) => { sent.push(says); return sent.length === 1 ? new Promise<ClaudeSaid>((_, reject) => { drop = reject; }) : Promise.resolve(answered); },
        }), 1);
        await settled();
        holding = true;
        say(body, 'first');
        await settled();
        expect(held.length).toBeGreaterThan(0);
        holding = false;
        answering = true;
        drop(new TypeError('Load failed'));
        await settled();
        say(body, 'second');
        await settled();
        // What the node said of the turn before it had the words comes back now.
        for (const resolve of held.splice(0)) resolve({ ...am, answering: false });
        await settled();
        expect(sent).toEqual(['first']);
        answering = false;
        for (let tries = 0; sent.length < 2 && tries < 50; tries++) await settled();
        expect(sent).toEqual(['first', 'second']);
        stop();
    });

    // "The chat was left: what the node answers after that starts nothing": a dropped say asked about
    // as the chat is left is not followed, and what waited is not said.
    test('a dropped say answered for after the chat was left starts nothing', async () => {
        const body = document.createElement('div');
        let answering = true;
        let holding = false;
        const held: Array<(is: ClaudeAm) => void> = [];
        const sent: string[] = [];
        const stop = drawClaude(body, node({
            am: () => holding ? new Promise<ClaudeAm>(resolve => { held.push(resolve); }) : Promise.resolve({ ...am, answering }),
            say: (says) => { sent.push(says); return sent.length === 1 ? dropped() : Promise.resolve(answered); },
        }), 1);
        await settled();
        holding = true;
        say(body, 'first');
        say(body, 'second');
        await settled();
        stop();
        holding = false;
        for (const resolve of held.splice(0)) resolve({ ...am, answering: true });
        await settled();
        answering = false;
        for (let tries = 0; tries < 20; tries++) await settled();
        expect(sent).toEqual(['first']);
    });

    // Stopping a followed turn is no stop of the next say: its refusal is drawn.
    test('a followed turn stopped leaves the next say its own refusal', async () => {
        const body = document.createElement('div');
        let answering = true;
        let says = 0;
        const stop = drawClaude(body, node({
            am: () => Promise.resolve({ ...am, answering }),
            say: () => ++says === 1 ? dropped() : Promise.reject(new Error('/api/agent/say: HTTP 500 Claude Code did not answer: exit status 1')),
            stop: () => { answering = false; return Promise.resolve({ ...am, answering: false }); },
        }), 1);
        await settled();
        say(body, 'first');
        await settled();
        body.querySelector<HTMLButtonElement>('.claude-send')!.click();
        await settled();
        say(body, 'install htop');
        await settled();
        expect(failedShown(body)).toBe(true);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('install htop');
        stop();
    });

    // Spike: a tool it reached for and was not allowed is said with the answer.
    test('what it was not allowed is said', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({
            say: () => Promise.resolve({ ...answered, denied: ['Write', 'WebFetch'] }),
        }));
        await settled();
        say(body, 'write it down');
        await settled();
        const denied = body.querySelector('.claude-denied')?.textContent ?? '';
        expect(denied).toContain('Write');
        expect(denied).toContain('WebFetch');
        stop();
    });

    // Spike: a node with no Node Agent says so, in the node's words.
    test('a node with no Node Agent says why', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({
            am: () => Promise.reject(new Error("/api/agent?harness=claude: HTTP 404 this node's am.toml names no Node Agent")),
        }));
        await settled();
        expect(body.querySelector('.claude-who')?.textContent).toContain('names no Node Agent');
        expect(body.querySelector<HTMLButtonElement>('.claude-send')!.disabled).toBe(true);
        stop();
    });

    // Spike: Claude Code still being fetched is said, and saying is still possible.
    test('why it is not ready is said', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({}, { ...am, claude_code: '', not_ready: 'Claude Code is still being fetched' }));
        await settled();
        expect(body.querySelector('.claude-who')?.textContent).toContain('Claude Code is still being fetched');
        stop();
    });
});

describe('Claude - Jenny', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }

    // Jenny: opened while it answers somebody else, it draws that turn as it goes.
    test('a turn already going is followed', async () => {
        const body = document.createElement('div');
        let reads = 0;
        const stop = drawClaude(body, node(
            { read: () => { reads++; return Promise.resolve(session); } },
            { ...am, session: SESSION, answering: true },
        ), 1);
        await settled();
        await new Promise(resolve => setTimeout(resolve, 20));
        expect(reads).toBeGreaterThan(1);
        expect(body.querySelector('.claude-status')?.textContent).toContain('answering');
        stop();
    });

    // "kinda buggy still is, the text linger even after i sent it"
    test('the box empties when it is said, before the agent answers', async () => {
        const body = document.createElement('div');
        const asked = node({ say: () => new Promise<ClaudeSaid>(() => {}) });
        const stop = drawClaude(body, asked, 1);
        await settled();
        say(body, 'hey, own https://github.com/teranos/QNTX/pull/1508 please');
        await settled();
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('');
        expect(body.querySelector('.claude-status')?.textContent).toContain('answering');
        stop();
    });

    // "the sent button needs to change"
    // "into a stop button"
    test('while it answers, an empty box\'s button stops the turn, and words in the box are said instead', async () => {
        const body = document.createElement('div');
        let stopped = 0;
        const sent: string[] = [];
        const stop = drawClaude(body, node({
            say: (says) => { sent.push(says); return new Promise<ClaudeSaid>(() => {}); },
            stop: () => { stopped++; return Promise.resolve({ ...am, answering: false }); },
        }), 1);
        await settled();
        const button = () => body.querySelector<HTMLButtonElement>('.claude-send')!;
        expect(button().getAttribute('aria-label')).toBe('Say');

        say(body, 'count to a million');
        await settled();
                expect(button().getAttribute('aria-label')).toBe('Stop');

        // 「[Opus 5.5] Words typed while it answers: the button says them.」
        const box = body.querySelector<HTMLTextAreaElement>('.claude-says')!;
        box.value = 'and then?';
        box.dispatchEvent(new Event('input'));
        expect(button().getAttribute('aria-label')).toBe('Say');
        box.value = '';
        box.dispatchEvent(new Event('input'));

        button().click();
        await settled();
        expect(stopped).toBe(1);
        expect(sent).toEqual(['count to a million']);
        stop();
    });

    // "WHEN I PRESS ON THE PENDING MESSAGE AGAIN, IT IS SAYING, SEND NOW? AND THEN YOU CLICK ON IT, AND YOU INTERRUPT AND SEND IT NOW"
    test('a waiting message pressed asks send now, and pressed again stops the turn and is said next', async () => {
        const body = document.createElement('div');
        const sent: string[] = [];
        const ends: Array<{ resolve: (said: ClaudeSaid) => void; reject: (err: Error) => void }> = [];
        let stopped = 0;
        const stop = drawClaude(body, node({
            say: (says) => { sent.push(says); return new Promise<ClaudeSaid>((resolve, reject) => { ends.push({ resolve, reject }); }); },
            // Stopped, the turn going ends unanswered, as the node says it.
            stop: () => { stopped++; ends[0].reject(new Error('Claude Code did not answer')); return Promise.resolve({ ...am, answering: false }); },
        }), 1);
        await settled();
        say(body, 'count to a million');
        await settled();
        say(body, 'first that waits');
        say(body, 'the urgent one');
        await settled();
        const rows = () => Array.from(body.querySelectorAll<HTMLElement>('.chat-waiting'));
        const urgent = rows()[1];
        expect(urgent.querySelector('.chat-waiting-said')?.textContent).toBe('waiting');

        // Pressed once: it asks, and nothing is stopped.
        urgent.click();
        expect(urgent.querySelector('.chat-waiting-said')?.textContent).toBe('send now?');
        expect(stopped).toBe(0);
        expect(sent).toEqual(['count to a million']);

        // Pressed again: the turn is stopped, and it is said ahead of what waited before it.
        urgent.click();
        await settled();
        expect(stopped).toBe(1);
        expect(sent).toEqual(['count to a million', 'the urgent one']);
        expect(rows().map(r => r.querySelector('.chat-text')?.textContent)).toEqual(['first that waits']);
        // What the stopped turn was said with is not said again, and no failure is drawn for it.
        expect(body.querySelector('.claude-failed')?.textContent).toBe('');
        stop();
    });

    // 「[Opus 5.5] An agent the node cannot stop keeps its send button.」
    test('an agent with no stop keeps its send button while it answers', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({ say: () => new Promise<ClaudeSaid>(() => {}) }), 1);
        await settled();
        say(body, 'count to a million');
        await settled();
        expect(body.querySelector<HTMLButtonElement>('.claude-send')!.getAttribute('aria-label')).toBe('Say');
        stop();
    });

    // "i wish to be able to send multipl emessahes, like i do now, here in claude code, if you get me"
    test('what is said while it answers waits, shown as waiting, and is said when the turn before it ends', async () => {
        const body = document.createElement('div');
        const answers: Array<(said: ClaudeSaid) => void> = [];
        const sent: string[] = [];
        const stop = drawClaude(body, node({
            say: (says) => { sent.push(says); return new Promise<ClaudeSaid>(resolve => { answers.push(resolve); }); },
        }), 1);
        await settled();
        say(body, 'first');
        await settled();
        expect(body.querySelector<HTMLButtonElement>('.claude-send')!.disabled).toBe(false);
        say(body, 'second');
        say(body, 'third');
        await settled();
        const waiting = () => Array.from(body.querySelectorAll('.chat-waiting')).map(r => r.querySelector('.chat-text')?.textContent);
        expect(sent).toEqual(['first']);
        expect(waiting()).toEqual(['second', 'third']);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('');

        answers[0](answered);
        await settled();
        expect(sent).toEqual(['first', 'second']);
        expect(waiting()).toEqual(['third']);
        expect(body.querySelector('.claude-status')?.textContent).toContain('answering');

        answers[1](answered);
        await settled();
        expect(sent).toEqual(['first', 'second', 'third']);
        expect(waiting()).toEqual([]);

        answers[2](answered);
        await settled();
        expect(body.querySelector('.claude-status')?.textContent).not.toContain('answering');
        stop();
    });

    // "i wish to be able to send multipl emessahes, like i do now, here in claude code, if you get me"
    // In Claude Code a message that waits stays with the session it was typed in: a chat left for
    // another harness's tab still says what waits to the harness it was typed for.
    test('what waits is said to the harness it was typed for, after its chat was left for another tab', async () => {
        const body = document.createElement('div');
        const answers: Array<(said: ClaudeSaid) => void> = [];
        const sent: string[] = [];
        const stop = drawClaude(body, node({
            say: (says) => { sent.push(says); return new Promise<ClaudeSaid>(resolve => { answers.push(resolve); }); },
        }), 1);
        await settled();
        say(body, 'first');
        await settled();
        say(body, 'second');
        await settled();
        // Another tab pressed: this chat is settled and another drawn in its place.
        stop();
        answers[0](answered);
        await settled();
        expect(sent).toEqual(['first', 'second']);
        answers[1](answered);
        await settled();
    });

    // A refusal does not cost the words: what was refused is back in the box, what waited behind it still waits, and none of it is said.
    test('a refusal puts what was refused back in the box, keeps what waited waiting, and says none of it until Say', async () => {
        const body = document.createElement('div');
        const answers: Array<{ resolve: (said: ClaudeSaid) => void; reject: (err: Error) => void }> = [];
        const sent: string[] = [];
        const stop = drawClaude(body, node({
            say: (says) => { sent.push(says); return new Promise<ClaudeSaid>((resolve, reject) => { answers.push({ resolve, reject }); }); },
        }), 1);
        await settled();
        say(body, 'first');
        await settled();
        say(body, 'second');
        await settled();
        answers[0].reject(new Error('/api/agent/say: HTTP 500 Claude Code did not answer: exit status 1'));
        await settled();
        const waiting = () => Array.from(body.querySelectorAll('.chat-waiting')).map(r => r.querySelector('.chat-text')?.textContent);
        expect(sent).toEqual(['first']);
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('first');
        expect(waiting()).toEqual(['second']);

        body.querySelector<HTMLButtonElement>('.claude-send')!.click();
        await settled();
        expect(sent).toEqual(['first', 'first']);
        answers[1].resolve(answered);
        await settled();
        expect(sent).toEqual(['first', 'first', 'second']);
        expect(waiting()).toEqual([]);
        stop();
    });

    // A node standing in for /api/files: each picture sent up is a file of its own.
    const files = () => {
        shelved = (file: File) => file.text().then(named => ({ id: `f-${named}`, filename: 'said.png', size: named.length }) as realFiles.FileUploadResult);
        return { restore: () => { shelved = null; } };
    };
    const picked = (body: HTMLElement, named: string) => {
        const pick = body.querySelector<HTMLInputElement>('.claude-pick')!;
        Object.defineProperty(pick, 'files', { value: [new Blob([named], { type: 'image/png' })], configurable: true });
        pick.dispatchEvent(new Event('change'));
    };

    // Each thing said keeps the picture it was said with, through a refusal.
    test('a refusal costs no picture: each waiting one keeps its own, and a picture picked since is left in the box', async () => {
        const body = document.createElement('div');
        const answers: Array<{ resolve: (said: ClaudeSaid) => void; reject: (err: Error) => void }> = [];
        const sent: Array<[string, string]> = [];
        const shelf = files();
        try {
            const stop = drawClaude(body, node({
                say: (says, _mode, carried) => { sent.push([says, carried?.file_id ?? '']); return new Promise<ClaudeSaid>((resolve, reject) => { answers.push({ resolve, reject }); }); },
            }), 1);
            await settled();
            picked(body, 'one');
            say(body, 'first');
            await settled();
            picked(body, 'two');
            say(body, 'second');
            await settled();
            // Typed and picked since, not yet said.
            picked(body, 'three');
            body.querySelector<HTMLTextAreaElement>('.claude-says')!.value = 'third';
            answers[0].reject(new Error('/api/agent/say: HTTP 500 Claude Code did not answer: exit status 1'));
            await settled();
            const waiting = () => Array.from(body.querySelectorAll('.chat-waiting')).map(r => r.querySelector('.chat-text')?.textContent);
            expect(waiting()).toEqual(['first', 'second']);
            expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('third');

            body.querySelector<HTMLButtonElement>('.claude-send')!.click();
            // Each say answered once it has been made, in the order made; one never made fails here.
            for (let i = 1; i <= 3; i++) {
                for (let tries = 0; answers.length <= i && tries < 50; tries++) await settled();
                expect(answers.length).toBeGreaterThan(i);
                answers[i].resolve(answered);
            }
            await settled();
            expect(sent).toEqual([['first', 'f-one'], ['first', 'f-one'], ['second', 'f-two'], ['third', 'f-three']]);
            stop();
        } finally { shelf.restore(); }
    });

    // An answer read before a later one is not drawn over it.
    test('a session read that comes back after a later one does not draw over it', async () => {
        const body = document.createElement('div');
        const answers: Array<(said: ClaudeSaid) => void> = [];
        let answeredCount = 0;
        const reads: Array<() => void> = [];
        const sessionAfter = (n: number): SessionRead => ({ ...session, turns: [...session.turns, { at: '2026-10-05T09:00:05Z', speaker: 'assistant', text: `answer ${n}`, of: `s-${n}` }] });
        const stop = drawClaude(body, node({
            say: () => new Promise<ClaudeSaid>(resolve => { answers.push(said => { answeredCount++; resolve(said); }); }),
            read: () => { const n = answeredCount; return new Promise<SessionRead>(resolve => { reads.push(() => resolve(sessionAfter(n))); }); },
        }), 1);
        await settled();
        say(body, 'first');
        await settled();
        say(body, 'second');
        await settled();
        answers[0](answered);
        await settled();
        // 「[Opus 5.5] The one read the first answer asks for, settle's, is held back; what was read before it is let through.」
        const at = reads.length - 1;
        const held = reads[at]!;
        for (const [i, read] of reads.entries()) if (i < at) read();
        await settled();
        answers[1](answered);
        await settled();
        for (const [i, read] of reads.entries()) if (i > at) read();
        await settled();
        for (const [i, read] of reads.entries()) if (i > at) read();
        await settled();
        expect(body.querySelector('.claude-session')!.textContent).toContain('answer 2');
        held();
        await settled();
        expect(body.querySelector('.claude-session')!.textContent).toContain('answer 2');
        stop();
    });
});

describe('Claude - the session while it runs', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }

    const event = (kind: string, text: string, tool = ''): LiveEvent => ({ kind, text, tool, tool_use_id: '', at: '2026-10-28T22:35:16Z', mark: '1' });

    // "it doesnt stream in, only the [tool] and [mcp] pieces fly in."
    // The words are drawn as the stream hands them, while say has not answered.
    test('the words of a turn going are drawn before say answers, and the live view empties when it has', async () => {
        const body = document.createElement('div');
        let landed: ((e: LiveEvent) => void) | null = null;
        let ended: (() => void) | null = null;
        let answer: ((said: ClaudeSaid) => void) | null = null;
        const stop = drawClaude(body, node({
            say: () => new Promise(resolve => { answer = resolve; }),
            live: (onEvent, onEnd) => { landed = onEvent; ended = onEnd; return () => {}; },
        }));
        await settled();
        say(body, 'how long has the box been up?');
        await settled();
        expect(landed).not.toBeNull();
        const live = body.querySelector<HTMLElement>('.chat-live')!;
        // What was said is the transcript's to show, written down before the turn: not drawn twice.
        expect(live.textContent).not.toContain('[human]');
        expect(live.querySelector('.chat-you')?.textContent).toBe('how long has the box been up?');

        landed!({ ...event('tool_use', 'Bash', 'Bash'), input: '{"command":"uptime"}' });
        landed!(event('tool_result', 'up 3 days, 2 users'));
        landed!(event('delta', 'Up 3'));
        landed!(event('delta', ' days.'));
        // The thing itself, no speaker in front of it.
        const rows = Array.from(live.querySelectorAll('.chat-row')).map(r => r.textContent?.trim());
        expect(rows).toEqual(['how long has the box been up?', '$ uptime', 'up 3 days, 2 users', 'Up 3 days.']);
        expect(live.textContent).not.toContain('[tool]');
        // Still answering: say has not come back.
        expect(body.querySelector('.claude-status')?.textContent).toContain('answering');

        landed!(event('text', 'Up 3 days.'));
        expect(live.querySelectorAll('.chat-said').length).toBe(1);
        landed!(event('ended', 'Up 3 days.'));
        ended!();
        answer!(answered);
        await settled();
        // The transcript has it now, and the live view is empty.
        expect(live.childElementCount).toBe(0);
        expect(body.querySelector('.claude-session')!.textContent).toContain('Up 3 days.');
        expect(body.querySelector<HTMLButtonElement>('.claude-send')!.disabled).toBe(false);
        stop();
    });

    // 「[Opus 5.5] > Doesn’t seem like anything is happening」
    // 「[Opus 5.5] What the turn waits on before its agent starts is said where "answering…" stands, and is no row of the chat.」
    test('what the turn waits on is said in place of answering, until it prints', async () => {
        const body = document.createElement('div');
        let landed: ((e: LiveEvent) => void) | null = null;
        const stop = drawClaude(body, node({
            say: () => new Promise(() => {}),
            live: onEvent => { landed = onEvent; return () => {}; },
        }));
        await settled();
        say(body, 'who are you?');
        await settled();
        const status = () => body.querySelector('.claude-status-text')?.textContent;
        expect(status()).toBe('answering…');
        landed!(event('waiting', 'qntx-a waits for an agent in the agents\' core to finish: mycelia says 772 MiB available'));
        expect(status()).toBe('qntx-a waits for an agent in the agents\' core to finish: mycelia says 772 MiB available');
        expect(body.querySelector('.chat-live')!.textContent).not.toContain('mycelia');
        landed!(event('delta', 'I am'));
        expect(status()).toBe('answering…');
        stop();
    });

    // "「[Opus 5.5] why do i see the result come in twice on myy phone,a dn then it dissapears, like a bug」"
    // 「[Opus 5.5] The session was read twice once it answered: after the first read the answer stood in the session」
    // 「[Opus 5.5] and in the live view, until the second came back. On a slow node that was seconds.」
    test('the answer is never in the session and in the live view at once', async () => {
        const body = document.createElement('div');
        let landed: ((e: LiveEvent) => void) | null = null;
        let answer: ((said: ClaudeSaid) => void) | null = null;
        const reads: Array<() => void> = [];
        const after: SessionRead = { ...session, turns: [...session.turns, { at: '2026-10-05T09:01:00Z', speaker: 'assistant', text: 'It answered once.', of: 's-9' }] };
        let answeredYet = false;
        const stop = drawClaude(body, node({
            say: () => new Promise(resolve => { answer = said => { answeredYet = true; resolve(said); }; }),
            read: () => { const read = answeredYet ? after : session; return new Promise<SessionRead>(resolve => { reads.push(() => resolve(read)); }); },
            live: onEvent => { landed = onEvent; return () => {}; },
        }));
        await settled();
        for (const read of reads) read();
        await settled();
        say(body, 'did it answer?');
        await settled();
        landed!(event('text', 'It answered once.'));
        const live = body.querySelector<HTMLElement>('.chat-live')!;
        const inSession = () => body.querySelector('.claude-session')!.textContent!.includes('It answered once.');
        const inLive = () => live.textContent!.includes('It answered once.');
        expect(inLive()).toBe(true);

        const before = reads.length;
        answer!(answered);
        await settled();
        // 「[Opus 5.5] Each read of the session let through, one at a time: at no moment is it drawn in both.」
        for (let at = before; at < reads.length; at++) {
            expect(inSession() && inLive()).toBe(false);
            reads[at]!();
            await settled();
            expect(inSession() && inLive()).toBe(false);
        }
        expect(inSession()).toBe(true);
        expect(inLive()).toBe(false);
        stop();
    });

    // "including +/- diffs fly by"
    test('an edit flies by as what was and what is, a write as what is, and a tool with no shape as its input whole', async () => {
        const { toolUseShown } = await import('./chat');
        const edit = toolUseShown('Edit', JSON.stringify({ file_path: 'a.go', old_string: 'x := 1\ny := 2', new_string: 'x := 3' }));
        expect(Array.from(edit.children).map(c => c.textContent)).toEqual(['edited a.go', '- x := 1', '- y := 2', '+ x := 3']);
        expect(edit.querySelectorAll('.chat-del').length).toBe(2);
        expect(edit.querySelectorAll('.chat-add').length).toBe(1);
        const write = toolUseShown('Write', JSON.stringify({ file_path: 'b.md', content: 'hi' }));
        expect(Array.from(write.children).map(c => c.textContent)).toEqual(['wrote b.md', '+ hi']);
        const mcp = toolUseShown('mcp__qntx__reach_list', '{"path":"/api/agent"}');
        expect(mcp.textContent).toContain('asked qntx: reach_list');
        expect(mcp.textContent).not.toContain('mcp__');
        expect(mcp.textContent).toContain('"path": "/api/agent"');
        expect(toolUseShown('Read', '{"file_path":"c.ts"}').textContent).toBe('read c.ts');
    });

    // "I WANT A CHAT, I DONT WANT A READER": the session is drawn as the chat, never by the reader.
    test('the session is the chat: text to select, no row to press, no label, no chip, no spacer', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        const chat = body.querySelector<HTMLElement>('.claude-session')!;
        expect(chat.querySelector('.tr-turn')).toBeNull();
        expect(chat.querySelector('.tr-chip')).toBeNull();
        expect(chat.querySelector('.tr-spacer')).toBeNull();
        expect(chat.textContent).not.toContain('[human]');
        expect(chat.textContent).not.toContain('[assistant]');
        expect(chat.textContent).not.toContain('[tool]');
        const rows = Array.from(chat.querySelectorAll('.chat-row')).map(r => r.textContent?.trim());
        expect(rows).toEqual(['last talked Oct 5 09:00', 'how long has the box been up?', '$ uptime', 'Up 3 days.']);
        expect(chat.querySelector('.chat-you')).not.toBeNull();
        // It has been a while since 2026-10-05: the chat says when we last talked, once, at the top.
        expect(chat.querySelector('.chat-row')!.textContent).toContain('last talked');
        stop();
    });

    test('the harness starting or resuming is not a line of the conversation', async () => {
        const { renderChat } = await import('./chat');
        const body = document.createElement('div');
        renderChat(body, { ...session, turns: [...session.turns, { at: '2026-10-05T09:00:05Z', speaker: 'session', text: 'Start resume', of: 'x-1' }] });
        expect(body.textContent).not.toContain('Start resume');
        expect(body.textContent).not.toContain('session');
    });

    test('after the fact a tool says what it did, a compaction says it happened, and nothing hovers', async () => {
        const { renderChat } = await import('./chat');
        const body = document.createElement('div');
        renderChat(body, { ...session, turns: [
            { at: '2026-10-05T09:00:01Z', speaker: 'edit', text: 'server/a.go', of: 'e-1' },
            { at: '2026-10-05T09:00:02Z', speaker: 'mcp', text: 'mcp__qntx__reach_list', of: 'm-1' },
            { at: '2026-10-05T09:00:03Z', speaker: 'compaction', text: 'compacted', of: 'c-1' },
        ] });
        const rows = Array.from(body.querySelectorAll('.chat-row')).map(r => r.textContent?.trim());
        // "most hide it between something else tht you can expand": one after another, what tools did is one line.
        expect(Array.from(body.querySelectorAll('.chat-fold > summary')).map((s) => s.textContent).slice(-1)).toEqual(['edited server/a.go · asked qntx: reach_list']);
        expect(rows.slice(-3)).toEqual(['edited server/a.go', 'asked qntx: reach_list', 'the context was compacted here']);
        expect(body.textContent).not.toContain('[');
        expect(body.querySelector('[title]')).toBeNull();
    });

    // A node from before live has no stream: the element reads the session as it did.
    test('a node with no live still answers through the transcript', async () => {
        const body = document.createElement('div');
        const stop = drawClaude(body, node());
        await settled();
        say(body, 'how long has the box been up?');
        await settled();
        expect(body.querySelector('.claude-session')!.textContent).toContain('Up 3 days.');
        expect(body.querySelector('.chat-live')!.childElementCount).toBe(0);
        stop();
    });
});


describe('Claude - live read off fetch', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }

    const sse = (chunks: string[], status = 200) => {
        const utf8 = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({
            start(controller) { for (const chunk of chunks) controller.enqueue(utf8.encode(chunk)); controller.close(); },
        });
        return new Response(status === 200 ? body : 'the Node Agent is not in a turn', { status, headers: { 'Content-Type': 'text/event-stream' } });
    };

    // An event split across chunks is one event, and end ends it once.
    test('events are read whole across chunks, and end is the end', async () => {
        const { readLive } = await import('./claude-element');
        const original = globalThis.fetch;
        const asked: string[] = [];
        globalThis.fetch = ((url: string) => { asked.push(url); return Promise.resolve(sse([
            'data: {"kind":"delta","text":"Up","tool":"","tool_use_id":"","at":"","mark":"1"}\n\n',
            'data: {"kind":"delta","text":" 3 da',
            'ys.","tool":"","tool_use_id":"","at":"","mark":"2"}\n\nevent: end\ndata: {"events":[],"live":false,"mark":"3"}\n\n',
        ])); }) as typeof fetch;
        try {
            const got: string[] = [];
            let ends = 0;
            readLive('/api/agent/live?harness=claude', e => got.push(e.text), () => { ends++; });
            await settled();
            expect(asked).toEqual(['/api/agent/live?harness=claude']);
            expect(got).toEqual(['Up', ' 3 days.']);
            expect(ends).toBe(1);
        } finally { globalThis.fetch = original; }
    });

    // Nothing answers between turns: that ends it, and whoever listens asks again.
    test('a refusal ends the read', async () => {
        const { readLive } = await import('./claude-element');
        const original = globalThis.fetch;
        globalThis.fetch = (() => Promise.resolve(sse([], 404))) as typeof fetch;
        try {
            let ends = 0;
            readLive('/api/agent/live?harness=claude', () => {}, () => { ends++; });
            await settled();
            expect(ends).toBe(1);
        } finally { globalThis.fetch = original; }
    });
});

// "Being able to annotate and send a picture is of critical importance"
// A screenshot marked up on the phone is saved as FullSizeRender.jpeg: JPEG bytes. Named said.png, the
// node refused it: HTTP 400 file content does not match extension .png.
describe('Claude - a picture goes up as what it is', () => {
    const sentUp = async (kind: string): Promise<File> => {
        const up: File[] = [];
        shelved = (file: File) => { up.push(file); return Promise.resolve({ id: 'f-1', filename: file.name, size: file.size } as realFiles.FileUploadResult); };
        try {
            const body = document.createElement('div');
            const stop = drawClaude(body, node(), 1);
            await settled();
            const pick = body.querySelector<HTMLInputElement>('.claude-pick')!;
            Object.defineProperty(pick, 'files', { value: [new File(['marked up'], 'FullSizeRender.jpeg', { type: kind })], configurable: true });
            pick.dispatchEvent(new Event('change'));
            say(body, 'look');
            for (let tries = 0; up.length === 0 && tries < 50; tries++) await settled();
            stop();
            return up[0]!;
        } finally { shelved = null; }
    };

    test('Tim: a picture marked up on the phone, a JPEG, goes up named a JPEG', async () => {
        const file = await sentUp('image/jpeg');
        expect(file.name).toBe('said.jpg');
        expect(file.type).toBe('image/jpeg');
    });

    test('Spike: each kind the node takes keeps its own name', async () => {
        expect((await sentUp('image/png')).name).toBe('said.png');
        expect((await sentUp('image/webp')).name).toBe('said.webp');
        expect((await sentUp('image/gif')).name).toBe('said.gif');
    });
});

// 「[Opus 5.5] How long a chat took to open, told to the node: who answers, the transcript, and the newest line drawn.」
describe('Claude - the opening is timed', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }
    function timing() {
        const told: string[] = [];
        const timed = () => ({
            answered: () => told.push('answered'),
            read: () => told.push('read'),
            drawn: (turns: number) => told.push(`drawn ${turns}`),
            failed: (why: string) => told.push(`failed ${why}`),
            left: () => told.push('left'),
        });
        return { told, timed: timed as any };
    }

    test('Tim: opened on a session, it is told who answered, the transcript read, and drawn with its turns', async () => {
        const body = inElement();
        const { told, timed } = timing();
        const stop = drawClaude(body, node({}, { ...am, session: SESSION }), undefined, { timed });
        await settled();
        stop();
        expect(told).toEqual(['answered', 'read', 'drawn 3', 'left']);
    });

    test('Spike: with nothing said yet it is drawn with no turns', async () => {
        const body = inElement();
        const { told, timed } = timing();
        const stop = drawClaude(body, node(), undefined, { timed });
        await settled();
        stop();
        expect(told).toEqual(['answered', 'drawn 0', 'left']);
    });

    test('Spike: a node that does not say who answers is a failed opening', async () => {
        const body = inElement();
        const { told, timed } = timing();
        const stop = drawClaude(body, node({ am: () => Promise.reject(new Error('HTTP 502')) }), undefined, { timed });
        await settled();
        stop();
        expect(told).toEqual(['failed who answers: HTTP 502', 'left']);
    });

    test('Spike: a transcript that could not be read is a failed opening', async () => {
        const body = inElement();
        const { told, timed } = timing();
        const stop = drawClaude(body, node({ read: () => Promise.reject(new Error('HTTP 500')) }, { ...am, session: SESSION }), undefined, { timed });
        await settled();
        stop();
        expect(told).toEqual(['answered', 'failed read: HTTP 500', 'left']);
    });
});

// 「[Opus 5.5] On the phone the chat waited 20 s for a session of 5000 turns, 4.6 MB, and 6 s more to draw them:」
// 「[Opus 5.5] it opens on its newest turns, and what came before is there when asked for.」
describe('Claude - it opens on its newest turns', () => {
    const turns = (n: number, from = 0): SessionRead['turns'] => Array.from({ length: n }, (_, i) => (
        { at: '2026-10-05T09:00:00Z', speaker: (from + i) % 2 === 0 ? 'human' : 'assistant', text: `turn ${from + i}`, of: `t-${from + i}` }));
    const many = (n: number, last?: number): SessionRead => {
        const all = turns(n);
        return { ...session, turns: last && last < n ? all.slice(n - last) : all, spoken: all.filter(turn => turn.speaker === 'human').length };
    };

    test('Tim: the chat asks the node for its newest turns', async () => {
        const asked: Array<number | undefined> = [];
        const body = document.createElement('div');
        const stop = drawClaude(body, node({ read: (last) => { asked.push(last); return Promise.resolve(session); } }, { ...am, session: SESSION }));
        await settled();
        expect(asked).toEqual([200]);
        expect(body.querySelector('.chat-earlier')).toBeNull();
        stop();
    });

    test('Spike: a session holding more than it gave offers what came before, and pressed, reads it whole', async () => {
        const asked: Array<number | undefined> = [];
        const body = document.createElement('div');
        const stop = drawClaude(body, node({ read: (last) => { asked.push(last); return Promise.resolve(many(250, last)); } }, { ...am, session: SESSION }));
        await settled();
        expect(body.textContent).toContain('turn 249');
        expect(body.textContent).not.toContain('turn 49 ');
        expect(body.querySelector('.chat-row:not(.chat-earlier)')?.textContent).not.toBe('turn 0');
        const earlier = body.querySelector<HTMLButtonElement>('.chat-earlier');
        expect(earlier).not.toBeNull();
        earlier!.click();
        await settled();
        expect(asked).toEqual([200, undefined]);
        expect(body.textContent).toContain('turn 0');
        expect(body.querySelector('.chat-earlier')).toBeNull();
        stop();
    });

    // 「[Opus 5.5] The person's turns are counted in the whole session, as the node says: in the newest turns alone, a say」
    // 「[Opus 5.5] the node has would read as no more of theirs once their oldest turn shown is pushed out.」
    test('Jenny: a dropped say the node has is no failure, though the newest turns hold no more of the person\'s', async () => {
        const body = document.createElement('div');
        const shown: SessionRead = { ...session, turns: [{ at: '2026-10-05T09:00:00Z', speaker: 'human', text: 'how long has the box been up?', of: 'p-1' }, { at: '2026-10-05T09:00:04Z', speaker: 'assistant', text: 'Up 3 days.', of: 's-3' }], spoken: 2 };
        const had: SessionRead = { ...session, turns: [{ at: '2026-10-05T09:00:04Z', speaker: 'assistant', text: 'Up 3 days.', of: 's-3' }, { at: '2026-10-05T09:01:00Z', speaker: 'human', text: 'install htop', of: 'p-4' }], spoken: 3 };
        let said = false;
        const stop = drawClaude(body, node({ say: () => { said = true; return Promise.reject(new TypeError('Load failed')); }, read: () => Promise.resolve(said ? had : shown) }, { ...am, session: SESSION }));
        await settled();
        say(body, 'install htop');
        await settled();
        expect(body.querySelector('.claude-failed sacred-error')).toBeNull();
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')!.value).toBe('');
        stop();
    });
});

// "How could I prove that it's taking x amount of time before I even get to see the chat transcript?"
// 「[Opus 5.5] On the phone, in the chat, where it can be screenshot: not the console.」
describe('Claude - it shows how long it took to open', () => {
    if (!USE_JSDOM) {
        test.skip('Skipped locally (run with USE_JSDOM=1 to enable)', () => {});
        return;
    }
    // "Same goes for this one, it also breaks contract"
    // 「[Opus 5.5] The opening is the one error element, in the tray: the window form gives it minimise, close and drag.」
    const morphed = () => new Promise(r => setTimeout(r, 50));
    const opened: string[] = [];
    afterEach(() => {
        for (const id of opened.splice(0)) {
            if (tray.has(id)) tray.remove(id);
            document.querySelectorAll(`[data-element-id="${CSS.escape(id)}"]`).forEach(e => e.remove());
        }
    });
    // 「[Opus 5.5] The chat inside an element, as the page holds one: the element is what data-element-id names.」
    function inChatElement(): HTMLElement {
        const element = document.createElement('div');
        element.dataset.elementId = `chat:test-${++elements}`;
        const body = document.createElement('div');
        element.appendChild(body);
        document.body.appendChild(element);
        placed.push(element);
        opened.push(`opened-${element.dataset.elementId}`);
        return body;
    }
    const openingOf = (body: HTMLElement): HTMLElement | null => {
        const id = `opened-${body.closest<HTMLElement>('[data-element-id]')!.dataset.elementId}`;
        return document.querySelector<HTMLElement>(`[data-element-id="${CSS.escape(id)}"]`);
    };
    test('Tim: the opening of its element is the error element, each step in it', async () => {
        const body = inChatElement();
        const stop = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        const element = body.closest<HTMLElement>('[data-element-id]')!;
        tellElement({ id: element.dataset.elementId!, title: 'Node Agent', at: '', tookMs: 41234, over: true, steps: [
            { what: 'who answers', fromMs: 0, toMs: 300 }, { what: 'transcript', fromMs: 300, toMs: 41234 },
        ] });
        await morphed();
        const shown = openingOf(body)!;
        expect(shown.dataset.form).toBe('window');
        expect(shown.classList.contains('error-element')).toBe(true);
        expect(shown.dataset.severity).toBe('warn');
        expect(shown.dataset.symbol).toBe('⚠');
        expect(shown.querySelector('.error-window-title')?.textContent).toBe('opened in 41.2 s');
        expect(shown.querySelector('.error-window-body')?.textContent).toBe('who answers 0.3 s\ntranscript 40.9 s');
        expect(shown.querySelector('button[title="Minimize"]')).not.toBeNull();
        expect(body.contains(shown)).toBe(false);
        stop();
    });

    // "Hide if everything is lower than 1s, otherwise show but able to dismiss"
    test('Tim: an opening where everything took under a second is not drawn', async () => {
        const body = inChatElement();
        const stop = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        const element = body.closest<HTMLElement>('[data-element-id]')!;
        tellElement({ id: element.dataset.elementId!, title: 'Node Agent', at: '', tookMs: 900, over: false, steps: [
            { what: 'who answers', fromMs: 0, toMs: 300 }, { what: 'transcript', fromMs: 300, toMs: 900 },
        ] });
        await morphed();
        expect(openingOf(body)).toBeNull();
        stop();
    });

    test('Spike: one step of a second is enough to draw it', async () => {
        const body = inChatElement();
        const stop = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        const element = body.closest<HTMLElement>('[data-element-id]')!;
        tellElement({ id: element.dataset.elementId!, title: 'Node Agent', at: '', tookMs: 999, over: false, steps: [
            { what: 'transcript', fromMs: 0, toMs: 1000 },
        ] });
        await morphed();
        expect(openingOf(body)).not.toBeNull();
        stop();
    });

    test('Jenny: closed, it stays dismissed when the chat is drawn again in its element', async () => {
        const body = inChatElement();
        const first = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        const element = body.closest<HTMLElement>('[data-element-id]')!;
        tellElement({ id: element.dataset.elementId!, title: 'Node Agent', at: '', tookMs: 2400, over: false, steps: [] });
        await morphed();
        openingOf(body)!.querySelector<HTMLButtonElement>('button[title="Close"]')!.click();
        await morphed();
        expect(openingOf(body)).toBeNull();
        first();
        const again = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        await morphed();
        expect(openingOf(body)).toBeNull();
        again();
    });

    // 「[Opus 5.5] A harness pressed draws the chat anew in the same element, which opens no more: its opening stays the one element.」
    test('Jenny: the chat drawn again in its element leaves its opening the one element', async () => {
        const body = inChatElement();
        const first = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        const element = body.closest<HTMLElement>('[data-element-id]')!;
        tellElement({ id: element.dataset.elementId!, title: 'Node Agent', at: '', tookMs: 41234, over: true, steps: [
            { what: 'who answers', fromMs: 0, toMs: 300 }, { what: 'transcript', fromMs: 300, toMs: 41234 },
        ] });
        await morphed();
        const shown = openingOf(body);
        first();
        const again = drawClaude(body, node({}, { ...am, session: SESSION }));
        await settled();
        await morphed();
        const id = `opened-${element.dataset.elementId}`;
        expect(document.querySelectorAll(`[data-element-id="${CSS.escape(id)}"]`).length).toBe(1);
        expect(openingOf(body)).toBe(shown);
        expect(shown?.querySelector('.error-window-title')?.textContent).toBe('opened in 41.2 s');
        again();
    });

    test('Spike: another element\'s opening is not drawn here', async () => {
        const body = inChatElement();
        const stop = drawClaude(body, node());
        await settled();
        tellElement({ id: 'someone-else', title: 'x', at: '', tookMs: 5, over: false, steps: [] });
        await morphed();
        expect(openingOf(body)).toBeNull();
        expect(document.querySelector('[data-element-id="opened-someone-else"]')).toBeNull();
        stop();
    });
});
