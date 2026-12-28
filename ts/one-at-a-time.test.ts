import { describe, test, expect } from 'bun:test';
import { oneAtATime } from './one-at-a-time';

const noAccount = new Error('403');
const isNoAccount = (e: unknown) => e === noAccount;

/** A node keeps one half-admission for a browser: a login takes the place of the one before. */
function node() {
    let held = 0;
    let logins = 0;
    return {
        logins: () => logins,
        async signIn(): Promise<string> {
            held = ++logins;
            const askedUnder = held;
            await Bun.sleep(5);
            if (held !== askedUnder) throw new Error('no login ceremony');
            return 'signed in';
        },
    };
}

describe('oneAtATime — Tim is back from the provider, and two ways in sign him in', () => {
    test('two logins at once are what the node refuses', async () => {
        const n = node();
        const both = await Promise.allSettled([n.signIn(), n.signIn()]);
        expect(both[0].status).toBe('rejected');
    });

    test('the account landed first: the print waits for it', async () => {
        const n = node();
        const signing = oneAtATime<string>();
        const both = [signing.after(n.signIn, isNoAccount), signing.join(n.signIn)];
        expect(await Promise.all(both)).toEqual(['signed in', 'signed in']);
        expect(n.logins()).toBe(1);
    });

    test('the print went first: the account waits for it', async () => {
        const n = node();
        const signing = oneAtATime<string>();
        const both = [signing.join(n.signIn), signing.after(n.signIn, isNoAccount)];
        expect(await Promise.all(both)).toEqual(['signed in', 'signed in']);
        expect(n.logins()).toBe(1);
    });

    test('the print went first and spoke for no account: the account that landed signs in', async () => {
        const n = node();
        const signing = oneAtATime<string>();
        const print = signing.join(async () => { await Bun.sleep(1); throw noAccount; });
        const landed = signing.after(n.signIn, isNoAccount);
        const both = await Promise.allSettled([print, landed]);
        expect(both[0]).toEqual({ status: 'rejected', reason: noAccount });
        expect(both[1]).toEqual({ status: 'fulfilled', value: 'signed in' });
    });

    test('a passkey declined is declined for both, and the next press asks again', async () => {
        const n = node();
        const declined = new Error('declined');
        const signing = oneAtATime<string>();
        const print = signing.join(async () => { await Bun.sleep(1); throw declined; });
        const landed = signing.after(n.signIn, isNoAccount);
        const both = await Promise.allSettled([print, landed]);
        expect(both.map((r) => r.status === 'rejected' && r.reason === declined)).toEqual([true, true]);
        expect(n.logins()).toBe(0);
        expect(await signing.join(n.signIn)).toBe('signed in');
    });
});
