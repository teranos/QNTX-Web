/**
 * "why is Node Connectors special compared to the rest, why does it deserver boutique code, why is it allowed to break"
 * "the solution is probably less not more"
 */

import { describe, test, expect, mock, beforeEach, afterEach } from 'bun:test';
import { nodeDID, NODE_SAYS_ITS_KEY_AT } from './node';

const originalFetch = globalThis.fetch;
beforeEach(() => { (window as any).__BACKEND_URL__ = 'https://node.example'; });
afterEach(() => {
    globalThis.fetch = originalFetch;
    delete (window as any).__BACKEND_URL__;
});

/** The node answering every ask with this, and the paths it was asked. */
function nodeAnswers(body: unknown, status = 200): string[] {
    const asked: string[] = [];
    globalThis.fetch = mock((url: unknown) => {
        asked.push(String(url));
        return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
    }) as unknown as typeof fetch;
    return asked;
}

describe('Tim: who the node is', () => {
    test('is the key the node says of itself, asked in one place', async () => {
        const asked = nodeAnswers({ issuer: 'https://node.example', did: 'did:key:z6MkTheNode' });
        expect(await nodeDID()).toBe('did:key:z6MkTheNode');
        expect(asked).toEqual(['https://node.example' + NODE_SAYS_ITS_KEY_AT]);
    });
});

describe('Spike: a node that does not say', () => {
    test('no key in what it says is an error that names where it was asked', async () => {
        nodeAnswers({ issuer: 'https://node.example' });
        await expect(nodeDID()).rejects.toThrow(NODE_SAYS_ITS_KEY_AT);
    });

    test('a refusal is the error the node gave', async () => {
        nodeAnswers({ error: 'the node is starting' }, 503);
        await expect(nodeDID()).rejects.toThrow('the node is starting');
    });
});
