/**
 * 「[Opus 5.6] One sign-in at a time, and what the other way in does meanwhile.」
 */

// 「[Opus 5.6] A person back from a provider signs in two ways at once: the account that landed, and the」
// 「[Opus 5.6] print that presses itself. Two passkeys were asked 65 ms apart, and Firefox and macOS」
// 「[Opus 5.6] refused one each. With one passkey and two logins, the second login took the place of the」
// 「[Opus 5.6] one the passkey was asked under, and the node knew no ceremony for its answer」
// 「[Opus 5.6] (q.sbvh.nl, 2026-12-28 01:19 and 01:36 UTC).」
export interface OneAtATime<T> {
    /** Asks, or waits for the answer of what is asked already. */
    join(ask: () => Promise<T>): Promise<T>;
    /** Waits for what is asked already, and asks only when that was no answer to this. */
    after(ask: () => Promise<T>, noAnswer: (e: unknown) => boolean): Promise<T>;
}

export function oneAtATime<T>(): OneAtATime<T> {
    let asked: Promise<T> | null = null;
    function begin(ask: () => Promise<T>): Promise<T> {
        const mine = ask().finally(() => { asked = null; });
        asked = mine;
        return mine;
    }
    return {
        join: (ask) => asked ?? begin(ask),
        async after(ask, noAnswer) {
            while (asked) {
                try {
                    return await asked;
                } catch (e) {
                    if (!noAnswer(e)) throw e;
                }
            }
            return begin(ask);
        },
    };
}
