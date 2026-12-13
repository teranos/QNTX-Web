/**
 * Tests for apiFetch HTTP transport.
 *
 * Controls backendUrl via window.__BACKEND_URL__ (no module mock needed).
 * Mocks connectivity to verify reporting calls.
 */

import { describe, test, expect, mock, beforeEach, afterEach } from 'bun:test';

// Mock connectivity (prevents real singleton with timers/listeners)
const mockReportHttpSuccess = mock(() => {});
const mockReportHttpFailure = mock(() => {});
const mockReportUnauthenticated = mock(() => {});
const mockReportAuthenticated = mock(() => {});

mock.module('./connectivity', () => ({
    connectivity: {
        reportReachable: mockReportHttpSuccess,
        reportHttpFailure: mockReportHttpFailure,
        reportUnauthenticated: mockReportUnauthenticated,
        reportAuthenticated: mockReportAuthenticated,
    },
}));

const { apiFetch, failedAnswer } = await import('./http');

const originalFetch = globalThis.fetch;

beforeEach(() => {
    (window as any).__BACKEND_URL__ = 'http://backend:8771';
    mockReportHttpSuccess.mockClear();
    mockReportHttpFailure.mockClear();
    mockReportUnauthenticated.mockClear();
    mockReportAuthenticated.mockClear();
});

afterEach(() => {
    globalThis.fetch = originalFetch;
    delete (window as any).__BACKEND_URL__;
});

describe('Tim: apiFetch prepends backendUrl', () => {
    test('prepends backend URL to path', async () => {
        let capturedUrl = '';
        globalThis.fetch = mock((url: any, _init: any) => {
            capturedUrl = url;
            return Promise.resolve(new Response('ok', { status: 200 }));
        }) as any;

        await apiFetch('/api/canvas/elements');

        expect(capturedUrl).toBe('http://backend:8771/api/canvas/elements');
    });

    test('includes credentials: include', async () => {
        let capturedInit: RequestInit = {};
        globalThis.fetch = mock((_url: any, init: any) => {
            capturedInit = init;
            return Promise.resolve(new Response('ok', { status: 200 }));
        }) as any;

        await apiFetch('/api/test');

        expect(capturedInit.credentials).toBe('include');
    });
});

// 「[Opus 5.5] What each answer took, heard by whoever listens: the path, the status, the time on this page and the node's own.」
describe('what an answer took is heard', () => {
    test('Tim: the node said what it took, and the listener hears it with the path and status', async () => {
        const { onAnswered } = await import('./http');
        globalThis.fetch = mock(async () => new Response('{}', { status: 200, headers: { 'Server-Timing': 'node;dur=12.5' } })) as any;
        const heard: any[] = [];
        const stop = onAnswered(a => heard.push(a));
        await apiFetch('/api/agents/q/session?harness=claude');
        stop();
        await apiFetch('/api/after');
        expect(heard.length).toBe(1);
        expect(heard[0].path).toBe('/api/agents/q/session?harness=claude');
        expect(heard[0].status).toBe(200);
        expect(heard[0].node).toBe(12.5);
        expect(heard[0].ms).toBeGreaterThanOrEqual(0);
    });

    test('Spike: an answer without Server-Timing is heard with no node time', async () => {
        const { onAnswered, nodeTook } = await import('./http');
        globalThis.fetch = mock(async () => new Response('{}', { status: 401 })) as any;
        const heard: any[] = [];
        const stop = onAnswered(a => heard.push(a));
        await apiFetch('/api/x');
        stop();
        expect(heard[0].node).toBeNull();
        expect(heard[0].status).toBe(401);
        expect(nodeTook('cache;dur=3, node;dur=0.4')).toBe(0.4);
        expect(nodeTook('node')).toBeNull();
    });
});

// "With rows of most frequently firing errors"
// 「[Opus 5.5] Two failures of one Error of the node read the same, so the node counts them as one error.」
describe('a failed answer says what the node said', () => {
    const nodeSaid = (id: string, at: string) => JSON.stringify({
        at, code: { domain: 'qntx', reason: 'failed' }, context: { surface: 'list' },
        error: 'laye answered /laye/collected/for 429 Too Many Requests: error code: 1015', id,
        location: 'github.com/teranos/QNTX/server.refusalEnvelope:120', severity: 'error', source: 'qntx',
        surface: 'list', timestamp: 1797136549,
        title: 'laye answered /laye/collected/for 429 Too Many Requests: error code: 1015', why: '',
    });

    test('Tim: the node\'s Error is said by its title, and is the cause whole', () => {
        const failed = failedAnswer('/api/collected', 500, nodeSaid('qntx-1797136549779-2537', '2026-12-13T04:35:49.779177042Z'));
        expect(failed.message).toBe('/api/collected: HTTP 500 laye answered /laye/collected/for 429 Too Many Requests: error code: 1015');
        expect((failed.cause as { id: string }).id).toBe('qntx-1797136549779-2537');
    });

    test('Spike: the same Error twice, at two times, reads the same', () => {
        const first = failedAnswer('/api/collected', 500, nodeSaid('qntx-1797136549779-2537', '2026-12-13T04:35:49.779177042Z'));
        const again = failedAnswer('/api/collected', 500, nodeSaid('qntx-1797136551000-2540', '2026-12-13T04:35:51.000000000Z'));
        expect(again.message).toBe(first.message);
    });

    test('Jenny: a body that is no Error is said as it came', () => {
        expect(failedAnswer('/api/x', 502, 'Bad Gateway').message).toBe('/api/x: HTTP 502 Bad Gateway');
        expect(failedAnswer('/api/x', 500, '{"nope":1}').message).toBe('/api/x: HTTP 500 {"nope":1}');
    });
});
