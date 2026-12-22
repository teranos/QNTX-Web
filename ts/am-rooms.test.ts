/**
 * 「[Sonnet 5.5] The am element's switch for rooms: whether the node offers them, and ROOT's press that sheds them or brings them back.」
 */

import { describe, test, expect, mock, afterEach } from 'bun:test';

const noAnswer = () => Promise.resolve(new Response());
let answer: (path: string, init?: RequestInit) => Promise<Response> = noAnswer;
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
    apiFetch: (path: string, init?: RequestInit) => answer(path, init),
    apiJson: () => Promise.resolve({}),
    backendUrl: () => 'http://localhost',
    backendWsUrl: () => 'ws://localhost',
    backendPath: (path: string) => 'http://localhost' + path,
    sendMessage: () => false,
    connectWebSocket: () => {},
    registerHandler: () => {},
    unregisterHandler: () => {},
    ownSocket: () => null,
}));

const { roomsSection } = await import('./am-element');

afterEach(() => {
    answer = noAnswer;
    document.body.innerHTML = '';
});

const flush = async () => {
    for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0));
};

describe('Tim: ROOT sheds the rooms and brings them back', () => {
    test('rooms is a switch with both ends written on it, lit where the node offers rooms', () => {
        for (const [on, lit] of [[true, 'true'], [false, 'false']] as const) {
            const section = roomsSection(on, () => {});
            document.body.appendChild(section);
            const sw = section.querySelector<HTMLButtonElement>('button[role="switch"][data-switch="am-rooms"]')!;
            expect([...sw.querySelectorAll('[data-switch-end]')].map(e => e.textContent)).toEqual(['On', 'Off']);
            expect(sw.getAttribute('aria-checked')).toBe(lit);
            expect(section.querySelector('.element-pill')).toBeNull();
            section.remove();
        }
    });

    test('a press tells the node what rooms would become, and the page opens again to offer what the node offers now', async () => {
        let sent: unknown = null;
        answer = (path, init) => {
            sent = { path, body: JSON.parse(String(init?.body)) };
            return Promise.resolve(new Response('{}'));
        };
        let reopened = 0;
        const section = roomsSection(true, () => { reopened++; });
        document.body.appendChild(section);
        section.querySelector<HTMLButtonElement>('[data-switch="am-rooms"]')!.click();
        await flush();
        expect(sent).toEqual({ path: '/am/rooms', body: { enabled: 'false' } });
        expect(reopened).toBe(1);
    });
});

describe('Spike: a refusal is said beside the switch', () => {
    test('the node refuses: its words show, rooms stay as they were, the page is not reopened', async () => {
        answer = () => Promise.resolve(new Response(JSON.stringify({ id: 'ERR-1', error: 'only ROOT switches rooms', timestamp: 0 }), { status: 403 }));
        let reopened = 0;
        const section = roomsSection(false, () => { reopened++; });
        document.body.appendChild(section);
        const sw = section.querySelector<HTMLButtonElement>('[data-switch="am-rooms"]')!;
        sw.click();
        await flush();
        expect(section.querySelector('[data-switch-said]')?.textContent).toBe('only ROOT switches rooms');
        expect(sw.getAttribute('aria-checked')).toBe('false');
        expect(reopened).toBe(0);
    });
});
