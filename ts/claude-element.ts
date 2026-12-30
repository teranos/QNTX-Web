// The chat: an agent said to, and what it answers, as it answers it (drawClaude).
// "WHEN I AM IN A CHAT, I WANT A CHAT ONLY"
// "in terms of ui, this will be the Claude Element"
// What it is and why is ADR-048's; this draws what the claude signum answers.

import { declareSay, choicesFrom, preventDrag, waitingOn, type Choice, type Opening } from '@teranos/elements';
import { Pulse } from './sym';
import { apiJson } from './client';
import { log, SEG } from './logger.ts';
import { apiError, sacredEntry } from './components/sacred';
import { appendRow, renderAssistant, renderChat, chatRow, chatText, toolUseShown, contextOf, atBottom, keepingBottom, jumpToBottom, scrollToBottom, type SessionRead } from './chat';
import { spark } from './claude-spark';
import { uploadFile } from './api/files';
import { backendPath } from './client/url';
import { bearing } from './client/session';
import { collectedFrom, theCollection, type Collection } from './collected-element';
import { outboxFrom } from './outbox-element';
import { timeOpening } from './chat-opened';
import { OPENED_EVENT, dismissOpening, openedSlow, openedSteps, openedTook, openingDismissed, openingOf } from './opened-said';
import { errorWindow } from './components/element/error-window';

// Who the Node Agent is and how the node runs it (claude am).
export interface ClaudeAm {
    did: string;
    model: string;
    effort: string;
    permission_mode: string;
    permission_modes: string[];
    allow: string[];
    session: string;
    answering: boolean;
    claude_code: string;
    not_ready: string;
    // Whether Claude Code says it is signed in, by claude login, and how.
    signed_in: boolean;
    auth_method: string;
    // Every model a turn can be said to answer with; a node from before it says none.
    models?: string[];
}

// What it answered (claude say).
export interface ClaudeSaid {
    answer: string;
    is_error: boolean;
    subtype: string;
    session: string;
    model: string;
    claude_code: string;
    permission_mode: string;
    denied: string[];
    cost_usd: number;
    took_ms: number;
    unwritten: string;
}

// What travels with the words: a picture, as the id /api/files gave it.
// > say being able to carry an image sounds usefull to me
export interface Carried {
    file_id?: string;
}

// One line of the turn's stream as the harness printed it (protocol.SessionEvent):
// the session while it runs, beside the transcript, which is it after the fact.
// > it doesnt stream in, only the [tool] and [mcp] pieces fly in.
export interface LiveEvent {
    kind: string;
    text: string;
    tool: string;
    tool_use_id: string;
    input?: string;
    raw?: string;
    at: string;
    mark: string;
}

// The node, as this element asks it.
export interface NodeAgent {
    am(): Promise<ClaudeAm>;
    say(says: string, mode: string, carried?: Carried, model?: string): Promise<ClaudeSaid>;
    // 「[Opus 5.5] Its newest last turns, or every turn when last is not given.」
    read(last?: number): Promise<SessionRead | undefined>;
    // The turn going, each event as it lands, and ended when the node closes
    // it or nothing answers; what it gives back stops listening.
    live?(onEvent: (event: LiveEvent) => void, onEnd: () => void): () => void;
    // 「[Opus 5.5] Stops the turn going, as a person stops it. Only an agent the node can stop has it.」
    stop?(): Promise<ClaudeAm>;
    // What agents said to it, collected (collected-element.ts). Only an agent the node collects for has it.
    collected?: Collection;
    // Whose batch its chat shows, by DID, when that is not who this harness says it is: the node collects
    // for the Node Agent under its own DID, whatever harness its chat is in.
    collectedFor?(): Promise<string>;
}

// 「[Opus 5.5] How many of its newest turns a chat opens on. On the phone the whole session, 5000 turns,」
// 「[Opus 5.5] was 4.6 MB and took 20 s to come and 6 s to draw; its newest 200 were 67 KB.」
export const NEWEST_TURNS = 200;

/** The session read's query for its newest last turns, or none for every turn. */
export function newest(last: number | undefined): string {
    return last ? `&last=${last}` : '';
}

/** The say body: harness, words, the mode when one is chosen, and what is carried. */
export function sayBody(says: string, mode: string, carried: Carried | undefined, model = ''): string {
    const body: Record<string, string> = { harness: 'claude', says };
    if (mode) body.permission_mode = mode;
    if (model) body.model = model;
    if (carried?.file_id) body.file_id = carried.file_id;
    return JSON.stringify(body);
}

/** An agent of ROOT's kind at its path: the Node Agent at /api/agent, an element at /api/elements/<id>. */
function agentAt(at: string): NodeAgent {
    return {
        am: () => apiJson<{ claude: ClaudeAm }>(`${at}?harness=claude`).then(is => is.claude),
        say: (says, mode, carried, model) => apiJson<{ claude: ClaudeSaid }>(`${at}/say`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: sayBody(says, mode, carried, model),
        }).then(said => said.claude),
        // Its one session, read whole wherever whoever reads it stands.
        read: (last) => apiJson<{ transcript: SessionRead }>(`${at}/session?harness=claude${newest(last)}`)
            .then(answer => answer.transcript),
        // Server-sent events read off fetch, with the cookie every other call
        // carries: what EventSource does after a refusal is each browser's own,
        // and this is one thing in every browser. Nothing answers between turns
        // (404) and before the turn prints: that ends it, said in the console,
        // and whoever listens asks again.
        live: (onEvent, onEnd) => readLive(backendPath(`${at}/live?harness=claude`), onEvent, onEnd),
    };
}

/** Reads url as server-sent events until the node ends them or the reader stops; onEnd once, either way. */
export function readLive(url: string, onEvent: (event: LiveEvent) => void, onEnd: () => void): () => void {
    const stopping = new AbortController();
    let ended = false;
    const end = () => { if (!ended) { ended = true; onEnd(); } };
    fetch(url, { credentials: 'include', signal: stopping.signal, headers: bearing({ Accept: 'text/event-stream' }) })
        .then(async answer => {
            if (!answer.ok || !answer.body) {
                log.warn(SEG.ELEMENT, `[Claude] live: HTTP ${answer.status} ${(await answer.text()).slice(0, 200)}`);
                return;
            }
            const reader = answer.body.getReader();
            const utf8 = new TextDecoder();
            let held = '';
            for (;;) {
                const { value, done } = await reader.read();
                if (done) return;
                held += utf8.decode(value, { stream: true });
                // One event per blank line; each is its data line, and end is named.
                let cut = held.indexOf('\n\n');
                while (cut >= 0) {
                    const lines = held.slice(0, cut).split('\n');
                    held = held.slice(cut + 2);
                    const named = lines.find(line => line.startsWith('event: '))?.slice(7).trim() ?? '';
                    const data = lines.filter(line => line.startsWith('data: ')).map(line => line.slice(6)).join('\n');
                    if (named === 'end') return;
                    if (data) {
                        try { onEvent(JSON.parse(data) as LiveEvent); }
                        catch (err) { log.warn(SEG.ELEMENT, `[Claude] a live event did not parse: ${wordsOf(err)}`); }
                    }
                    cut = held.indexOf('\n\n');
                }
            }
        })
        .catch((err: unknown) => { if (!stopping.signal.aborted) log.warn(SEG.ELEMENT, `[Claude] live: ${wordsOf(err)}`); })
        .finally(end);
    return () => { stopping.abort(); end(); };
}

// What only the Node Agent in Claude Code has: the node stops its turn, and collects what agents say to it.
// Whoever draws its chat hands these to it (agents-element.ts): a chat without them has no stop and shows nothing that waits.
// "i want to be able to make it stop"
export const NODE_AGENT_AT = '/api/agent';
export const theNodeAgentsOwn: Pick<NodeAgent, 'stop' | 'collected'> = {
    stop: () => apiJson<{ claude: ClaudeAm }>('/api/agent/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ harness: 'claude' }),
    }).then(is => is.claude),
    collected: theCollection,
};

// The Node Agent in Claude Code, at the agent signum's path.
const theNode: NodeAgent = { ...agentAt(NODE_AGENT_AT), ...theNodeAgentsOwn };

// > AGENT PER ELEMENT, EACH ELEMENT IS ITS OWN CONVERSATION

// 「[Opus 5.5] > Kill all other agents, they are disposable. Do Phase Three now」

/** The element's own agent, at the elements signum's path (ADR-054): the node runs it in the agents' herdr-core (herdr phase 3). */
export function elementAgent(element: string): NodeAgent {
    return agentAt(`/api/elements/${encodeURIComponent(element)}`);
}

/** Begins a new conversation with the element's agent: the one it continued is forgotten. */
export function newElementChat(element: string): Promise<ClaudeAm> {
    return apiJson<{ claude: ClaudeAm }>(`/api/elements/${encodeURIComponent(element)}/new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ harness: 'claude' }),
    }).then(is => is.claude);
}

// What is said with a picture and no words.
const LOOK = 'Look at the picture.';

// "Being able to annotate and send a picture is of critical importance"
// 「[Opus 5.5] The node takes a picture whose name says what its bytes are: one marked up on the phone is a JPEG.」
const PICTURE_NAMES: Record<string, string> = {
    'image/png': 'said.png',
    'image/jpeg': 'said.jpg',
    'image/gif': 'said.gif',
    'image/webp': 'said.webp',
};

/** The picture as the node takes it: named for what it is. */
function pictureFile(picture: Blob): File {
    const type = picture.type || 'image/png';
    return new File([picture], PICTURE_NAMES[type] ?? `said.${type.split('/')[1] ?? 'png'}`, { type });
}

// How often a turn that is going is read again.
const FOLLOW_MS = 2000;

// Each chat drawn, numbered: its pill is an element, with an id of its own.
let drawn = 0;

function part<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    el.className = className;
    return el;
}

// The field's presses are drawn, as every chat app's are: a character is text, and text is the package's size.
const ICONS: Record<string, string> = {
    // "Replace + with a small paperclip like telegram does"
    paperclip: '<path transform="translate(12 12) scale(0.72) translate(-12 -12)" stroke-width="2.4" d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    '■': '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>',
};

// "the send button should be the pulse symbol, not an up arrow": ꩜ drawn as its spiral, two and a half turns out from
// the middle, so it is as sharp as the paperclip whatever font the device has.
function spiral(): string {
    const at: string[] = [];
    for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const turn = t * 2.5 * 2 * Math.PI;
        const r = 0.6 + 7.9 * t;
        at.push(`${(12 + r * Math.cos(turn)).toFixed(2)} ${(12 + r * Math.sin(turn)).toFixed(2)}`);
    }
    return `<path d="M${at.join(' L')}"/>`;
}
ICONS[Pulse] = spiral();

function drawIcon(button: HTMLElement, glyph: string): void {
    button.innerHTML = `<svg data-glyph="${glyph}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[glyph]}</svg>`;
}

// What stands for the node's own mode among the modes: none is sent, and what is said runs in the node's.
const NODES_OWN = 'permission mode';

function wordsOf(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

/**
 * The Node Agent drawn into body: who it is, its session, and where something
 * is said to it. What it gives back stops reading a turn that is going.
 */
export function drawClaude(body: HTMLElement, node: NodeAgent = theNode, every: number = FOLLOW_MS, opening: { image?: Blob; am?: ClaudeAm; timed?: typeof timeOpening } = {}): () => void {
    // 「[Opus 5.5] How long this chat takes to open, from here to its newest line painted, told to the node (chat-opened.ts).」
    const opened = (opening.timed ?? timeOpening)(() => body.closest<HTMLElement>('[data-element-id]')?.dataset.elementId ?? 'chat');
    const who = part('div', 'claude-who');
    who.textContent = 'Asking the node who answers…';
    const session = part('div', 'claude-session');
    // The turn going, as it is said: deltas as they land, each message whole
    // when it is, each tool as it is reached for. Emptied when the turn ends.
    const live = part('div', 'chat-live');
    // What was said while it answers, each said when the turn before it ends.
    // "i wish to be able to send multipl emessahes, like i do now, here in claude code, if you get me"
    const queued = part('div', 'chat-queued');
    // One conversation that scrolls: what was said, then what is being said, then what waits.
    const scroller = part('div', 'chat-scroll');
    scroller.append(session, live, queued);
    const status = part('div', 'claude-status');
    // The context the last message was answered on, in tokens.
    const context = part('span', 'claude-context');
    // "Hide if everything is lower than 1s, otherwise show but able to dismiss, so a nice transparent sacred error window
    // element, like the canvas placed one"
    // "THIS IS CANCER" / "THIS WAS NEVER AGREED TO": how long this chat took to open is said inside the chat, in context,
    // 「[Opus 5.5] under the conversation, and is no element of its own.」
    // "WHEN YOU DISMISS IT, ITS NOT DISMISSED, IT REMAINS": dismissed, it is taken out, and nothing of it is left.
    const openedShown = part('div', 'claude-opened');
    const showOpened = (opening: Opening): void => {
        if (!openedSlow(opening) || openingDismissed(opening)) { openedShown.replaceChildren(); openedShown.remove(); return; }
        const shown = errorWindow({
            severity: 'warn',
            title: openedTook(opening),
            text: openedSteps(opening),
            dismiss: { title: 'Dismiss', does: () => { dismissOpening(opening); keepingBottom(scroller, () => { openedShown.replaceChildren(); openedShown.remove(); }); } },
        });
        openedShown.replaceChildren(shown.element);
        if (!openedShown.isConnected) keepingBottom(scroller, () => scroller.after(openedShown));
    };
    const denied = part('div', 'claude-denied');
    const failed = part('div', 'claude-failed');

    // "would like ability to pick model as well": the model and the mode it is said with, chosen in one pill
    // above the field once the node said what it offers. "Why not do it like anthropic does, where its a combined model+effort pill"
    let modeChosen = '';
    let modelChosen = '';
    const says = part('textarea', 'claude-says');
    says.rows = 1;
    says.placeholder = 'Say something to the Node Agent';
    says.setAttribute('aria-label', 'Say something to the Node Agent');
    const send = part('button', 'claude-send');
    send.type = 'button';
    // "I dont want to diverge from what industry is doing": a chat's buttons
    // are glyphs, as the Claude app's are and as the room's send is. The words
    // stay, for a reader and a hover.
    drawIcon(send, Pulse);
    send.setAttribute('aria-label', 'Say');
    send.title = 'Say';
    // > being able to attach an imagine whne in a mobile chat
    const pick = part('input', 'claude-pick');
    pick.type = 'file';
    pick.accept = 'image/*';
    pick.hidden = true;
    const attach = part('button', 'claude-attach');
    attach.type = 'button';
    drawIcon(attach, 'paperclip');
    attach.setAttribute('aria-label', 'Picture');
    attach.title = 'Picture';
    const attached = part('div', 'claude-attached');
    const form = part('div', 'claude-say');
    form.append(pick, attached, attach, says, send);
    // What is typed and pressed here is not a drag of the element.
    preventDrag(form);
    preventDrag(session);
    // "the inputfield take up the entire bottom of the screen for chat elements like claude or pi"
    // "Inputfield an element yes, new form, inputfield": the package's input field, the picture at its start and
    // the say at its end, its pills above it. Declared once the node said what there is to choose.
    const declareField = (choosing: HTMLElement[], waits: HTMLElement[]): void => declareSay(says, { start: attach, end: send, pills: choosing, waiting: waits });

    body.replaceChildren(who, scroller, status, denied, failed, form);
    const toldBefore = openingOf(body);
    if (toldBefore) showOpened(toldBefore);
    const toldOpened = (event: Event) => {
        const of = event.target as Node | null;
        if (!of || typeof of.contains !== 'function' || !of.contains(body)) return;
        showOpened((event as CustomEvent<Opening>).detail);
    };
    document.addEventListener(OPENED_EVENT, toldOpened, true);

    let reading = '';
    let sending = false;
    let following: ReturnType<typeof setTimeout> | null = null;
    // 「[Opus 5.5] Each follow is its own run: an answer to an ended one asks nothing more.」
    let followRun = 0;
    let picture: Blob | null = null;
    let listening: (() => void) | null = null;
    // What agents said to it and waits, and what it said that waits, pills in its field while it is open.
    let stopCollected: (() => void) | null = null;
    let stopOutbox: (() => void) | null = null;
    // The chat was left: what the node answers after that starts nothing over whatever is drawn here next.
    let left = false;
    let draft: HTMLElement | null = null;
    let drafted = '';
    // One thing said: its words, what was typed for them, its picture, the mode and model it was said in, and its row while it waits.
    interface Said { words: string; typed: string; picture: Blob | null; mode: string; model: string; row?: HTMLElement }
    const waiting: Said[] = [];
    // After a refusal, the box holds the first of what waits: it is said ahead of what waits behind it.
    let boxHoldsFirst = false;
    // Each read of the session in the order asked, and the latest drawn: one asked before it is not drawn over it.
    let readsAsked = 0;
    let readDrawn = 0;

    // "the sent button needs to change"
    // "into a stop button"
    // "like literally every ai app does"
    // 「[Opus 5.5] While it answers, an empty box's button stops the turn; with words in」
    // 「[Opus 5.5] the box it says them, and they wait for the turn to end.」
    let answeringNow = false;
    const stops = (): boolean => answeringNow && !!node.stop && !says.value.trim() && !picture;
    const showSend = () => {
        const stopping = stops();
        drawIcon(send, stopping ? '■' : Pulse);
        send.setAttribute('aria-label', stopping ? 'Stop' : 'Say');
        send.title = stopping ? 'Stop' : 'Say';
        send.classList.toggle('claude-stop', stopping);
    };
    says.addEventListener('input', showSend);


    // A row of the live view: the thing itself, with no speaker in front of it.
    // "i dont want [tool] [read] [write] etc. because im in a convo, i prefer to
    // just see the whole thing, including +/- diffs fly by"
    const liveRow = (kind: string, ...parts: Node[]): HTMLElement => {
        const row = chatRow(kind, ...parts);
        keepingBottom(scroller, () => appendRow(live, row));
        return row;
    };

    // 「[Opus 5.5] > Doesn’t seem like anything is happening」
    // 「[Opus 5.5] Before the agent starts, the node says what it waits on (memory, as mycelia reads it):」
    // 「[Opus 5.5] said where "answering…" stands, until the turn prints.」
    const statusSays = (words: string) => {
        const said = status.querySelector<HTMLElement>('.claude-status-text');
        if (said && said.textContent !== words) said.textContent = words;
    };

    // What the stream says happened, drawn as it lands.
    const landed = (event: LiveEvent) => {
        if (event.kind === 'waiting') { statusSays(event.text); return; }
        statusSays('answering…');
        switch (event.kind) {
            case 'delta':
                if (!draft) { draft = liveRow('said', part('span', 'chat-words')); drafted = ''; }
                drafted += event.text;
                keepingBottom(scroller, () => { draft!.querySelector('.chat-words')!.textContent = drafted; });
                return;
            case 'text': {
                // The message whole: the deltas it was said in are done.
                sayContext(contextOf(event.raw ?? ''));
                const row = draft ?? liveRow('said', part('span', 'chat-words'));
                keepingBottom(scroller, () => { row.querySelector('.chat-words')!.innerHTML = renderAssistant(event.text); });
                draft = null;
                return;
            }
            case 'thinking':
                draft = null;
                // A thinking block whose words are kept back is nothing to draw.
                if (event.text) liveRow('thought', chatText(event.text));
                return;
            case 'tool_use':
                draft = null;
                sayContext(contextOf(event.raw ?? ''));
                liveRow('did', toolUseShown(event.tool, event.input ?? ''));
                return;
            case 'tool_result':
                draft = null;
                if (event.text) liveRow('got', chatText(event.text));
                return;
            case 'ended':
            case 'failed':
                draft = null;
                return;
        }
    };

    // Listening to the turn going; asked again while it goes, since live
    // has nothing before the turn prints and nothing between turns.
    const listen = () => {
        if (listening || !node.live) return;
        listening = node.live(landed, () => {
            listening = null;
            if (sending || following) setTimeout(() => { if (sending || following) listen(); }, 1000);
        });
    };

    // The picture to be said, shown until it is sent or let go of.
    const carry = (image: Blob | null) => {
        picture = image;
        showSend();
        attached.replaceChildren();
        if (!image) return;
        const shown = part('img', 'claude-picture');
        shown.src = URL.createObjectURL(image);
        shown.alt = 'the picture to be said';
        shown.addEventListener('load', () => URL.revokeObjectURL(shown.src));
        const drop = part('button', 'qntx-btn qntx-btn-small claude-drop');
        drop.textContent = '×';
        drop.setAttribute('aria-label', 'Without it');
        drop.title = 'Without it';
        drop.addEventListener('click', () => carry(null));
        attached.append(shown, drop);
    };
    attach.addEventListener('click', () => pick.click());
    pick.addEventListener('change', () => {
        const chosen = pick.files?.[0] ?? null;
        pick.value = '';
        if (chosen) carry(chosen);
    });
    if (opening.image) carry(opening.image);

    const fails = (what: string, err: unknown) => {
        const said = wordsOf(err);
        log.error(SEG.ELEMENT, `[Claude] ${what}: ${said}`);
        failed.replaceChildren(sacredEntry(apiError(`claude-${Date.now()}`, new Date().toISOString(), said, { surface: 'claude', region: what })));
    };

    // How many turns of the person's the session holds, as far as this chat knows: a say whose connection
    // dropped is the node's only when the session holds one more of them than when it was made.
    let spoken: number | null = null;
    // Only a read asked from here on may set it: one asked before a stop says nothing of the turn stopped.
    let countsFrom = 0;
    // 「[Opus 5.5] The node counts them in the whole session, which the newest turns alone cannot: a node from before it, which」
    // 「[Opus 5.5] gives every turn, is counted here.」
    const spokenIn = (read: SessionRead | null | undefined) => read?.spoken ?? (read?.turns ?? []).filter(turn => turn.speaker === 'human' || turn.speaker === 'person').length;
    // 「[Opus 5.5] Every turn, once the person asked for what came before the newest.」
    let whole = false;
    // 「[Opus 5.5] The read the person asked for what came before: it is drawn above them.」
    let growing = false;
    const earlier = (): HTMLButtonElement => {
        const press = part('button', 'qntx-btn qntx-btn-small chat-earlier');
        press.type = 'button';
        press.textContent = 'earlier turns';
        press.addEventListener('click', () => { press.disabled = true; whole = true; growing = true; void read(); });
        return press;
    };
    const read = (): Promise<void> => {
        const asked = ++readsAsked;
        // 「[Opus 5.5] What the chat is opened for: what was said in it.」
        // 「[Opus 5.5] On this chat's own session: a chat drawn in its place takes it away, and what it waits on with it.」
        const arrived = waitingOn(session, 'transcript');
        return node.read(whole ? undefined : NEWEST_TURNS)
        .then(answer => {
            if (!answer || asked < readDrawn) return;
            readDrawn = asked;
            opened.read();
            if (asked >= countsFrom) spoken = Math.max(spoken ?? 0, spokenIn(answer));
            // The column is drawn anew: where it stood is read before, and a
            // reader at the bottom is kept there; one who scrolled up is not moved.
            const drawn = session.querySelector('.chat-col') !== null;
            const follow = !drawn || atBottom(scroller);
            const stood = scroller.scrollTop;
            const high = scroller.scrollHeight;
            renderChat(session, answer);
            if (!whole && (answer.turns?.length ?? 0) >= NEWEST_TURNS) session.querySelector('.chat-col')?.prepend(earlier());
            // 「[Opus 5.5] What came before is drawn above where the reader stands: they stay at the turn they were reading.」
            if (!drawn) jumpToBottom(scroller); else if (follow) scrollToBottom(scroller); else scroller.scrollTop = stood + (growing ? scroller.scrollHeight - high : 0);
            growing = false;
            opened.drawn(answer.turns?.length ?? 0);
        })
        .catch((err: unknown) => { opened.failed(`read: ${wordsOf(err)}`); fails('read', err); })
        .finally(arrived);
    };

    // "CHAT MUST HAVE SOMETHING THAT ANIMATES"
    // "SO YOU KNOW THE SYSTEM IS THINKING"
    const sayContext = (tokens: number) => {
        if (tokens > 0) context.textContent = `${Math.round(tokens / 1000)}k of context`;
    };
    // A turn the person stopped is no refusal: what it was said with is not said again.
    let stoppedByThePerson = false;
    // A say whose connection dropped while the node had the words: its turn is followed to its end.
    let followed = false;
    // Counts the turns taken as followed: what the node said before one was taken says nothing of it.
    let taken = 0;

    // A row of what waits to be said.
    // "WHEN I PRESS ON THE PENDING MESSAGE AGAIN, IT IS SAYING, SEND NOW? AND THEN YOU CLICK ON IT, AND YOU INTERRUPT AND SEND IT NOW"
    // Pressed, it asks; pressed again, the turn going is stopped and it is said next.
    const waits = (it: Said) => {
        const label = part('span', 'chat-waiting-said');
        label.textContent = 'waiting';
        it.row = chatRow('you', chatText(it.words), label);
        it.row.classList.add('chat-waiting');
        let asked = false;
        it.row.addEventListener('click', () => {
            if (!node.stop || !sending) return;
            if (!asked) { asked = true; label.textContent = 'send now?'; it.row!.classList.add('chat-send-now'); return; }
            const at = waiting.indexOf(it);
            if (at < 0) return;
            waiting.splice(at, 1);
            waiting.unshift(it);
            label.textContent = 'sending';
            stoppedByThePerson = true;
            node.stop().catch((err: unknown) => { stoppedByThePerson = false; label.textContent = 'waiting'; asked = false; fails('stop', err); });
        });
        keepingBottom(scroller, () => queued.appendChild(it.row!));
    };

    const hold = (answering: boolean) => {
        answeringNow = answering;
        showSend();
        if (answering) { const said = part('span', 'claude-status-text'); said.textContent = 'answering…'; status.replaceChildren(spark(), said, context); }
        else status.replaceChildren(context);
    };

    const settle = (): Promise<void> => {
        if (following) { clearTimeout(following); following = null; followRun++; }
        if (listening) { listening(); listening = null; }
        // The turn is in the session now, read whole: its rows of the live view are done once it is drawn,
        // and the rows of a turn said after it are that turn's.
        const done = Array.from(live.children);
        const drawn = reading ? read().then(() => { for (const row of done) row.remove(); }) : Promise.resolve();
        if (!reading) live.replaceChildren();
        draft = null;
        hold(false);
        return drawn;
    };

    // A turn that is going is read again and again until the node says it ended.
    // 「[Opus 5.5] One ask at a time: the next goes a beat after the last answered. An」
    // 「[Opus 5.5] interval asked again while the node had not answered, so a slow node was」
    // 「[Opus 5.5] asked more the slower it was (18 asks of am in one 29 s page load, 2026-12-11).」
    const follow = () => {
        if (following) return;
        listen();
        const mine = ++followRun;
        const ask = () => {
            const asked = taken;
            node.am()
                .then(is => {
                    if (mine !== followRun) return;
                    // With live in hand the turn is drawn as it goes; the session is read once it ended.
                    if (is.session) { reading = is.session; if (!node.live) void read(); }
                    if (is.answering) listen();
                    if (asked === taken && !is.answering && (!sending || followed)) ended();
                })
                .catch((err: unknown) => { if (mine !== followRun) return; fails('follow', err); if (!sending) settle(); })
                .finally(() => { if (mine === followRun) following = setTimeout(ask, every); });
        };
        following = setTimeout(ask, every);
    };

    // A turn ended: one whose say dropped and was followed ends as a say does, and what waits is said.
    const ended = () => {
        if (!followed) { settle(); return; }
        followed = false;
        sending = false;
        settle();
        const next = waiting.shift();
        if (next) { next.row?.remove(); sayIt(next); }
    };

    // One thing said, as one turn of the node's.
    const sayIt = (it: Said) => {
        sending = true;
        // A stop belongs to the turn it was pressed in, never to a say made after it.
        stoppedByThePerson = false;
        hold(true);
        failed.replaceChildren();
        denied.textContent = '';
        // Your words, at once, where the turn goes on from.
        if (node.live) liveRow('you', chatText(it.words));
        follow();
        // The picture goes up first, as a file of the node's; what comes back names it to say.
        const carries: Promise<Carried | undefined> = it.picture
            ? uploadFile(pictureFile(it.picture)).then(stored => ({ file_id: stored.id }))
            : Promise.resolve(undefined);
        // A refusal does not cost the words, nor the picture they were said with: what was
        // refused waits again ahead of what waited behind it, and none of it is said until Say.
        const refused = (err: unknown) => {
            fails('say', err);
            waits(it);
            for (const one of waiting) queued.appendChild(one.row!);
            waiting.unshift(it);
            // An empty box takes it back, as it was typed, to be said again or changed.
            if (!says.value.trim() && !picture) {
                waiting.shift();
                it.row!.remove();
                says.value = it.typed;
                carry(it.picture);
                boxHoldsFirst = true;
            }
            sending = false;
            settle();
        };
        // Only a say that was made can have reached the node: a picture whose upload dropped did not.
        let made = false;
        const before = spoken;
        carries
            .then(carried => { made = true; return node.say(it.words, it.mode, carried, it.model); })
            .then(answer => {
                reading = answer.session;
                if (answer.denied.length > 0) denied.textContent = `It reached for ${answer.denied.join(', ')} and was not allowed.`;
                if (answer.unwritten) fails('session', new Error(`a row of the session was not written down: ${answer.unwritten}`));
                // "「[Opus 5.5] why do i see the result come in twice on myy phone,a dn then it dissapears, like a bug」"
                // 「[Opus 5.5] The session is read once, by settle, which takes the turn's live rows away as it draws it:」
                // 「[Opus 5.5] read here as well, the answer stood in the session and in the live view until the second read came back.」
            })
            .then(() => {
                if (spoken !== null) spoken = Math.max(spoken, (before ?? 0) + 1);
                stoppedByThePerson = false;
                sending = false;
                settle();
                const next = waiting.shift();
                if (next) { next.row?.remove(); sayIt(next); }
            }, (err: unknown) => {
                // A say never made was never said, stopped or not: its words and picture are refused, kept.
                if (!made) { refused(err); return; }
                // Stopped by the person: the turn ended as they asked, and what waits is said.
                if (stoppedByThePerson) {
                    stoppedByThePerson = false;
                    // Whether the node kept the stopped turn is not known until the session is read: unread
                    // (no session yet, or the read failed), a say that drops after it is refused, its words kept.
                    spoken = null;
                    countsFrom = readsAsked + 1;
                    // Whether the node kept the stopped turn is read, not guessed: what waits is said once the
                    // session is read, so it counts from the turns the node holds. Until then it is still a say going.
                    void settle().then(() => {
                        sending = false;
                        const next = waiting.shift();
                        if (next) { next.row?.remove(); sayIt(next); }
                    });
                    return;
                }
                // "The way that we do this error message is weird if we can still message"
                // No answer came back at all (fetch rejects with a TypeError, WebKit's "Load failed": the phone
                // let the connection go), which is not a refusal: the node may have the words and be answering.
                // It is asked: answering, or holding the words as the last it was said, the turn is the node's
                // and is followed to its end; neither, and they were refused.
                if (err instanceof TypeError) {
                    node.am()
                        .then(is => is.answering || node.read(NEWEST_TURNS).then(read => {
                            // The same words said before are no proof: only a turn of the person's more than there was.
                            const said = (read?.turns ?? []).filter(turn => turn.speaker === 'human' || turn.speaker === 'person');
                            return before !== null && spokenIn(read) > before && said[said.length - 1]?.text === it.words;
                        }))
                        .then(had => {
                            if (!had) { refused(err); return; }
                            // "The chat was left: what the node answers after that starts nothing."
                            if (left) return;
                            // Still a turn going: what is said meanwhile waits behind it, as behind any say.
                            followed = true;
                            taken++;
                            if (spoken !== null) spoken = Math.max(spoken, (before ?? 0) + 1);
                            follow();
                        }, () => refused(err));
                    return;
                }
                refused(err);
            });
    };

    const sendIt = () => {
        if (sending) { const it = typedIn(); if (it) { waits(it); waiting.push(it); } return; }
        const it = typedIn();
        // What the box holds goes ahead of what waits only when it is the first of it.
        if (it && (boxHoldsFirst || waiting.length === 0)) { boxHoldsFirst = false; sayIt(it); return; }
        if (it) { waits(it); waiting.push(it); }
        boxHoldsFirst = false;
        const next = waiting.shift();
        if (next) { next.row?.remove(); sayIt(next); }
    };

    // What is in the box, taken out of it to be said.
    const typedIn = (): Said | null => {
        const words = says.value.trim() || (picture ? LOOK : '');
        if (!words) return null;
        const it: Said = { words, typed: says.value.trim(), picture, mode: modeChosen, model: modelChosen };
        // "kinda buggy still is, the text linger even after i sent it": said is out of the box.
        says.value = '';
        carry(null);
        return it;
    };
    const stopIt = () => {
        send.disabled = true;
        failed.replaceChildren();
        stoppedByThePerson = true;
        const asked = taken;
        node.stop!()
            .then(is => { if (asked === taken && !is.answering && (!sending || followed)) ended(); })
            .catch((err: unknown) => { stoppedByThePerson = false; fails('stop', err); })
            .finally(() => { send.disabled = false; });
    };
    send.addEventListener('click', () => { if (stops()) stopIt(); else sendIt(); });
    says.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendIt(); }
    });

    const answered = waitingOn(who, 'who answers');
    // 「[Opus 5.5] Who answers, when whoever drew this chat was already told: asked again, it is asked twice.」
    (opening.am ? Promise.resolve(opening.am) : node.am())
        .then(is => {
            opened.answered();
            // "No need to show did key to user"
            who.textContent = [is.model, is.effort, is.not_ready].filter(Boolean).join('  ');
            // The titlebar is the element's one head: who answers is said here only when it could not be asked.
            who.hidden = !is.not_ready;
            // A harness with no permission modes, Pi, has no mode to choose here.
            // "claude element 'dontask' doesnt make sense there"
            const offered = is.permission_modes.filter(name => name !== 'dontAsk');
            // am.toml that gives no mode, or one not offered here (dontAsk), leaves the choice here,
            // and none is made for the speaker: what is said runs in the node's own. Without this
            // the choice showed nothing at all.
            const ownMode = offered.includes(is.permission_mode) ? is.permission_mode : '';
            modeChosen = ownMode;
            const models = is.models ?? [];
            modelChosen = models.includes(is.model) ? is.model : (models[0] ?? '');
            const offers: Choice[] = [];
            if (models.length) offers.push({ name: 'Model', options: models, value: modelChosen });
            if (offered.length) offers.push({ name: 'Permission mode', options: ownMode ? offered : [NODES_OWN, ...offered], value: ownMode || NODES_OWN });
            // "IF THERE ARE MESSAGES PENDING TO BE SENT, AS A COLLECTED BATCH, I SEE IT": what waits, pills
            // before the others in the field, seen whether or not anything is being said.
            const collected = node.collected;
            const inbox = collected ? collectedFrom(() => { hold(true); follow(); }, collected) : null;
            const outbox = collected ? outboxFrom(collected) : null;
            const chosen = (name: string, value: string): void => {
                if (name === 'Model') modelChosen = value;
                else modeChosen = value === NODES_OWN ? '' : value;
            };
            const pills: HTMLElement[] = [];
            if (offers.length) pills.push(choicesFrom({ id: `claude-choices-${++drawn}`, label: 'Model and permission mode', choices: offers, onChoose: chosen }));
            declareField(pills, inbox && outbox ? [inbox.element, outbox.element] : []);
            // Released, it is a turn of the agent's: the chat follows it as it does any.
            if (collected && inbox && outbox) {
                const whose = node.collectedFor ? node.collectedFor().catch(() => is.did) : Promise.resolve(is.did);
                void whose.then(did => {
                    if (did && !left) stopCollected = inbox.watch(did);
                    // What it said to other agents and is collected for them, in the same field.
                    if (did && !left) stopOutbox = outbox.watch(did);
                });
            }
            reading = is.session;
            if (reading) void read();
            else {
                session.textContent = 'Nothing has been said to it yet.';
                opened.drawn(0);
                // No session yet: none of the person's turns in it.
                spoken = Math.max(spoken ?? 0, 0);
            }
            if (is.answering) { hold(true); follow(); }
        })
        .catch((err: unknown) => {
            opened.failed(`who answers: ${wordsOf(err)}`);
            who.textContent = wordsOf(err);
            declareField([], []);
            send.disabled = true;
            log.warn(SEG.ELEMENT, `[Claude] the node did not say who answers: ${wordsOf(err)}`);
        })
        .finally(answered);

    return () => { left = true; document.removeEventListener(OPENED_EVENT, toldOpened, true); opened.left(); stopCollected?.(); stopCollected = null; stopOutbox?.(); stopOutbox = null; settle(); };
}

