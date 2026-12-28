import { describe, test, expect } from 'bun:test';
import { oneAtATime } from './one-at-a-time';

describe('oneAtATime — Tim is back from the provider, and two ways in ask for his passkey', () => {
    test('the second waits for the first, and both have its answer', async () => {
        let asks = 0;
        let answer: (said: string) => void = () => {};
        const ask = oneAtATime(() => { asks++; return new Promise<string>((done) => { answer = done; }); });
        const both = [ask(), ask()];
        answer('signed in');
        expect(await Promise.all(both)).toEqual(['signed in', 'signed in']);
        expect(asks).toBe(1);
    });

    test('a refusal reaches both as the same error, and the next press asks again', async () => {
        let asks = 0;
        const refused = new Error('declined');
        const ask = oneAtATime(async () => { if (++asks === 1) throw refused; return 'signed in'; });
        const both = await Promise.allSettled([ask(), ask()]);
        expect(both.map((r) => r.status === 'rejected' && r.reason === refused)).toEqual([true, true]);
        expect(await ask()).toBe('signed in');
        expect(asks).toBe(2);
    });
});
