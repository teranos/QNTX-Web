/**
 * 「[Opus 5.5] Whether the node's own GitHub asks ROOT to sign in again.」
 */

import { describe, test, expect } from 'bun:test';
import { signInAsked } from './github-sign-in';

const expired = 'no GitHub credential for namespace "system": namespace system\'s GitHub token 67e1b2c7 expired and was not refreshed: bad_refresh_token';

describe('the node asks for GitHub again', () => {
    test('the system namespace failing asks, with what the node said', () => {
        const status = { enabled: true, namespaces: [
            { namespace: 'Clean', auth_ok: false, auth_error: 'other' },
            { namespace: 'system', auth_ok: false, auth_error: expired },
        ] };
        expect(signInAsked(status)).toBe(expired);
    });

    test('the system namespace working asks nothing', () => {
        expect(signInAsked({ enabled: true, namespaces: [{ namespace: 'system', auth_ok: true }] })).toBeNull();
    });

    test('GitHub off, or no system namespace, asks nothing', () => {
        expect(signInAsked({ enabled: false, namespaces: [{ namespace: 'system', auth_ok: false, auth_error: expired }] })).toBeNull();
        expect(signInAsked({ enabled: true, namespaces: [] })).toBeNull();
        expect(signInAsked({ enabled: true })).toBeNull();
    });

    test('a failing namespace that says nothing still asks, and says so', () => {
        expect(signInAsked({ enabled: true, namespaces: [{ namespace: 'system', auth_ok: false }] })).toBe('the node did not say why its GitHub does not work');
    });
});
