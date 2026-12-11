import { describe, expect, test } from 'bun:test';
import { leavingFrom, nodeOf } from './leave';

// The deploy hands the build a DSN or nothing. Nothing is off, and off means
// no client exists, so the logger's third sink discards everything.

describe('Tim', () => {
    test('a DSN the build stamped turns the sink on, under the QNTX-Web commit', () => {
        const going = leavingFrom({
            __SENTRY_DSN__: 'https://key@ingest.example/1',
            __QNTX_WEB_BUILD__: { commit: 'aaa', build_time: 't', web: 'abc1234' },
        });
        expect(going).toEqual({ dsn: 'https://key@ingest.example/1', release: 'abc1234', node: '' });
    });
});

describe('Spike', () => {
    test('no DSN is off', () => {
        expect(leavingFrom({})).toBeNull();
        expect(leavingFrom({ __SENTRY_DSN__: '' })).toBeNull();
        expect(leavingFrom({ __SENTRY_DSN__: '   ' })).toBeNull();
    });

    test('a DSN with no build stamp still leaves, under an unknown release', () => {
        expect(leavingFrom({ __SENTRY_DSN__: 'https://key@ingest.example/1' })?.release).toBe('unknown');
    });
});

// "no, im saying, it sits next to it, as a 2nd dsn, and we still send to sentry if we cant send to the node"
// 「[Opus 5.5] The page's errors go to its node first, as qntx-web, at QNTX's ix/sentry.」
describe('Tim', () => {
    test('the node the build named is where errors go first', () => {
        expect(nodeOf({ __BACKEND_URL__: 'https://api.q.sbvh.nl' })).toBe('https://qntx-web@api.q.sbvh.nl/ix/sentry/1');
        expect(nodeOf({ __BACKEND_URL__: 'https://api.q.sbvh.nl/' })).toBe('https://qntx-web@api.q.sbvh.nl/ix/sentry/1');
        expect(leavingFrom({ __SENTRY_DSN__: 'https://key@ingest.example/1', __BACKEND_URL__: 'http://localhost:8771' })?.node)
            .toBe('http://qntx-web@localhost:8771/ix/sentry/1');
    });

    test('a page named no node answers to its own origin, as backendUrl does', () => {
        expect(nodeOf({ location: { origin: 'https://q.sbvh.nl' } })).toBe('https://qntx-web@q.sbvh.nl/ix/sentry/1');
    });
});

describe('Spike', () => {
    test('no node, or one that is no http URL, is none: errors go to the DSN alone', () => {
        expect(nodeOf({})).toBe('');
        expect(nodeOf({ __BACKEND_URL__: 'not a url' })).toBe('');
        expect(nodeOf({ location: { origin: 'tauri://localhost' } })).toBe('');
    });
});
