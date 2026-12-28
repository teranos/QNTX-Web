/**
 * One ask at a time: whoever asks while it is asked waits for the same answer.
 */

// 「[Opus 5.6] A person back from a provider was asked for their passkey twice, 65 ms apart: by the」
// 「[Opus 5.6] account that landed and by the print that presses itself. Firefox aborted the first and」
// 「[Opus 5.6] macOS refused the second while the first stood (q.sbvh.nl, 2026-12-28 01:19:51 UTC).」
export function oneAtATime<A extends unknown[], T>(ask: (...with_: A) => Promise<T>): (...with_: A) => Promise<T> {
    let asked: Promise<T> | null = null;
    return (...with_) => {
        if (asked) return asked;
        const mine = ask(...with_).finally(() => { asked = null; });
        asked = mine;
        return mine;
    };
}
