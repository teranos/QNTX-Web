/**
 * Agent element — the agent of a namespace, signed in on the person's own
 * account and said to.
 *
 * Personas: Tim (happy path), Spike (edge cases).
 */

import { describe, test, expect } from 'bun:test';
import { drawAgent, type NamespaceAgent, type SignedIn } from './agent-element';
import type { ClaudeAm, ClaudeSaid } from './claude-element';

const am = (signedIn: boolean): ClaudeAm => ({
    did: 'did:key:z6MkAgentOfPond', model: 'claude-opus-5-5', effort: 'low',
    permission_mode: 'auto', permission_modes: ['auto', 'plan'], allow: [],
    session: '', answering: false, claude_code: '/nix/store/claude', not_ready: '',
    signed_in: signedIn, auth_method: signedIn ? 'claude.ai' : '',
});

const said: ClaudeSaid = {
    answer: 'hello', is_error: false, subtype: 'success', session: 's1', model: 'claude-opus-5-5',
    claude_code: '2.1.289', permission_mode: 'auto', denied: [], cost_usd: 0, took_ms: 1, unwritten: '',
};

// A node whose agent of pond is in the state given, and whose sign-in takes the code shown.
function node(signedIn: boolean, log: string[] = []): NamespaceAgent {
    let signed = signedIn;
    return {
        am: () => { log.push('am'); return Promise.resolve(am(signed)); },
        say: () => Promise.resolve(said),
        read: () => Promise.resolve(undefined),
        begin: () => {
            log.push('begin');
            const begun: SignedIn = { url: 'https://claude.ai/oauth/authorize?code=true', signed_in: false, auth_method: '', api_provider: '' };
            return Promise.resolve(begun);
        },
        finish: (code) => {
            log.push(`finish ${code}`);
            signed = true;
            const done: SignedIn = { url: '', signed_in: true, auth_method: 'claude.ai', api_provider: 'firstParty' };
            return Promise.resolve(done);
        },
    };
}

const settled = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Agent - Tim', () => {
    // "Agent setup is the claude login flow"
    test('an agent not signed in is signed in by the URL given and the code brought back', async () => {
        const body = document.createElement('div');
        const log: string[] = [];
        drawAgent(body, 'pond', node(false, log));
        await settled();
        // The Agents element names the agent; nothing heads the chat but the titlebar.
        expect(body.querySelector<HTMLElement>('.agent-head')!.hidden).toBe(true);
        const begin = body.querySelector<HTMLButtonElement>('.agent-begin')!;
        expect(begin).not.toBeNull();
        expect(body.querySelector('.claude-say')).toBeNull();

        begin.click();
        await settled();
        const at = body.querySelector<HTMLAnchorElement>('.agent-url')!;
        expect(at.hidden).toBe(false);
        expect(at.href).toBe('https://claude.ai/oauth/authorize?code=true');
        expect(at.target).toBe('_blank');

        const code = body.querySelector<HTMLInputElement>('.agent-code')!;
        code.value = 'abc#123';
        body.querySelector<HTMLButtonElement>('.agent-finish')!.click();
        await settled();
        await settled();
        expect(log).toEqual(['am', 'begin', 'finish abc#123', 'am']);
        // Signed in, the conversation is drawn and the sign-in is gone.
        expect(body.querySelector('.agent-begin')).toBeNull();
        expect(body.querySelector('.claude-say')).not.toBeNull();
        expect(body.querySelector<HTMLTextAreaElement>('.claude-says')?.placeholder).toBe('Say something to the agent of pond');
    });

    // An agent already signed in is spoken to at once.
    test('an agent signed in is the conversation', async () => {
        const body = document.createElement('div');
        drawAgent(body, 'pond', node(true));
        await settled();
        await settled();
        expect(body.querySelector('.agent-begin')).toBeNull();
        expect(body.querySelector('.claude-say')).not.toBeNull();
        // "No need to show did key to user": who answers is said by its model.
        expect(body.querySelector('.claude-who')?.textContent).toContain('claude-opus-5-5');
        expect(body.querySelector('.claude-who')?.textContent).not.toContain('did:key');
    });
});

describe('Agent - Spike', () => {
    // The node says why there is no agent to draw, and nothing is offered in its place.
    test('a namespace that opted into no agent is said, and no sign-in is drawn', async () => {
        const body = document.createElement('div');
        const none: NamespaceAgent = {
            ...node(false),
            am: () => Promise.reject(new Error('pond opted into no agent: set one with agents set')),
        };
        drawAgent(body, 'pond', none);
        await settled();
        expect(body.querySelector('.agent-head')?.textContent).toBe('pond opted into no agent: set one with agents set');
        expect(body.querySelector('.agent-begin')).toBeNull();
        expect(body.querySelector('.claude-say')).toBeNull();
    });

    // "We shouldn't be displaying unavailable things to people"
    test('an agent whose Claude Code is still arriving is said so, and offered sign-in once it has arrived', async () => {
        const body = document.createElement('div');
        let asks = 0;
        const arriving: NamespaceAgent = {
            ...node(false),
            am: () => Promise.resolve(asks++ < 2 ? { ...am(false), not_ready: 'Claude Code is still being fetched' } : am(false)),
        };
        const stop = drawAgent(body, 'pond', arriving, {}, 1);
        await settled();
        expect(body.querySelector('.agent-head')?.textContent).toBe('Claude Code is still being fetched');
        expect(body.querySelector('.agent-begin')).toBeNull();
        await new Promise(resolve => setTimeout(resolve, 30));
        expect(asks).toBe(3);
        expect(body.querySelector<HTMLElement>('.agent-head')?.hidden).toBe(true);
        expect(body.querySelector('.agent-begin')).not.toBeNull();
        stop();
    });

    test('a node that does not answer while the agent is arriving is asked again, and sign-in is offered once it is ready', async () => {
        const body = document.createElement('div');
        let asks = 0;
        const flaky: NamespaceAgent = {
            ...node(false),
            am: () => {
                asks++;
                if (asks === 1) return Promise.resolve({ ...am(false), not_ready: 'Claude Code is still being fetched' });
                if (asks === 2) return Promise.reject(new Error('/api/agents/pond: HTTP 502'));
                return Promise.resolve(am(false));
            },
        };
        const stop = drawAgent(body, 'pond', flaky, {}, 1);
        await new Promise(resolve => setTimeout(resolve, 40));
        expect(asks).toBe(3);
        expect(body.querySelector<HTMLElement>('.agent-head')?.hidden).toBe(true);
        expect(body.querySelector('.agent-begin')).not.toBeNull();
        stop();
    });

    test('an agent that stays not ready is asked less often, to a cap', async () => {
        const body = document.createElement('div');
        const delays: number[] = [];
        const real = globalThis.setTimeout;
        globalThis.setTimeout = ((fn: () => void, ms?: number) => {
            if (ms !== undefined && ms >= 100) delays.push(ms);
            return real(fn, 0);
        }) as typeof setTimeout;
        try {
            const stuck: NamespaceAgent = {
                ...node(false),
                am: () => Promise.resolve({ ...am(false), not_ready: 'Claude Code did not arrive: the download was cut off' }),
            };
            const stop = drawAgent(body, 'pond', stuck, {}, 100);
            for (let i = 0; i < 20 && delays.length < 7; i++) await new Promise(resolve => real(resolve, 0));
            stop();
        } finally {
            globalThis.setTimeout = real;
        }
        expect(delays.slice(0, 7)).toEqual([100, 200, 400, 800, 1200, 1200, 1200]);
        expect(body.querySelector('.agent-head')?.textContent).toContain('did not arrive');
        expect(body.querySelector('.agent-begin')).toBeNull();
    });

    // A sign-in the node refuses to begin leaves the button to press again, and says why.
    test('a sign-in that does not begin is said, and can be pressed again', async () => {
        const body = document.createElement('div');
        const refusing: NamespaceAgent = {
            ...node(false),
            begin: () => Promise.reject(new Error('this node has no Claude Code to sign in to')),
        };
        drawAgent(body, 'pond', refusing);
        await settled();
        const begin = body.querySelector<HTMLButtonElement>('.agent-begin')!;
        begin.click();
        await settled();
        expect(begin.disabled).toBe(false);
        // 「[Opus 5.5] The error is drawn in the render's own root; what it says is its Error.」
        const shown = body.querySelector('.agent-failed sacred-error') as (HTMLElement & { error?: unknown }) | null;
        expect(JSON.stringify(shown?.error)).toContain('no Claude Code');
        expect(body.querySelector<HTMLAnchorElement>('.agent-url')?.hidden).toBe(true);
    });
});
