/**
 * 「[Opus 5.5] The GitHub element opens by itself where the node's own GitHub is refused (ADR-043).」
 */

// "no, but, the point is, it appears by itself, becaue it knows the login is expired"

import { describe, test, expect, mock } from 'bun:test';

// 「[Opus 5.5] What q.abcd.nl answered ROOT at 23:05 on 2026-12-13, the runner left out.」
const status = {
    enabled: true,
    namespaces: [{
        namespace: 'system', source: 'oauth', login: 'abcd', minted_by: 'github:1', revoked: false, auth_ok: false,
        auth_error: 'no GitHub credential for namespace "system": the refresh token passed is incorrect or expired.',
    }],
    runner: { path: '/opt/actions-runner', enabled: false },
    webhook: true, webhook_path: '/github/webhook', webhook_url: 'https://api.example/github/webhook',
};

const asked: string[] = [];
function answer(path: string): Response {
    asked.push(path);
    if (path.startsWith('/i/reaches')) return Response.json({ paths: ['/api/github'] });
    if (path === '/api/github') return Response.json(status);
    if (path === '/api/namespaces') return Response.json({ namespaces: [{ name: 'system' }] });
    return Response.json({});
}

mock.module('./client', () => ({
    connectivity: {
        get state() { return 'online' as const; },
        get authenticated() { return true; },
        subscribe: () => () => {},
        subscribeAuth: () => () => {},
        reportReachable: () => {},
        reportHttpFailure: () => {},
        reportUnauthenticated: () => {},
        reportAuthenticated: () => {},
        setWebSocketConnected: () => {},
    },
    apiFetch: (path: string) => Promise.resolve(answer(path)),
    apiJson: async (path: string) => (await answer(path)).json(),
    backendUrl: () => 'http://localhost',
    backendWsUrl: () => 'ws://localhost',
    backendPath: (path: string) => 'http://localhost' + path,
    sendMessage: () => false,
    connectWebSocket: () => {},
    registerHandler: () => {},
    unregisterHandler: () => {},
}));

const { openWhereSignInIsAsked, ELEMENT_ID } = await import('./github-element');
const { tray, getForm } = await import('@teranos/elements');

describe('ROOT opens the app while the node\'s GitHub is refused', () => {
    test('the GitHub element is in the tray, open, without being asked for', async () => {
        // 「[Opus 5.5] audience.ts asks through client/http, which is not stubbed: what it fetches is answered here.」
        const real = globalThis.fetch;
        globalThis.fetch = ((url: string) => {
            const u = new URL(String(url), 'http://localhost');
            // 「[Opus 5.5] This DOM has no backend, so apiFetch puts "null" before the path.」
            const path = u.pathname.startsWith('/null/') ? u.pathname.slice('/null'.length) : u.pathname;
            return Promise.resolve(answer(path + u.search));
        }) as typeof fetch;
        try {
            await openWhereSignInIsAsked();
        } finally {
            globalThis.fetch = real;
        }
        expect(asked.slice(0, 2)).toEqual(['/i/reaches?paths=%2Fapi%2Fgithub', '/api/github']);
        expect(tray.has(ELEMENT_ID)).toBe(true);
        await new Promise(r => setTimeout(r, 0));
        const el = document.querySelector(`[data-element-id="${ELEMENT_ID}"]`) as HTMLElement;
        expect(el).toBeTruthy();
        expect(getForm(el)).toBe('window');
    });
});
