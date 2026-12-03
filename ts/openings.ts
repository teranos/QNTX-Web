/**
 * 「[Opus 5.5] Every opening of an element, leaving: how long it took and each step, as the」
 * 「[Opus 5.5] phone's power does (QNTX-App src/power.rs). The same off switch as」
 * 「[Opus 5.5] everything else that leaves (leave.ts): no DSN, no client, and it is discarded.」
 *
 * "App knows about battery usage and reports it. Live"
 * "You yourself set the acceptable limit at around 2 sec"
 *
 * 「[Opus 5.5] One over the limit (@teranos/elements' OPENING_LIMIT_MS) is an issue of its」
 * 「[Opus 5.5] element, so it is in the list of what is wrong before anyone is shown it.」
 */

import * as Sentry from '@sentry/browser';
import type { Opening } from '@teranos/elements';

export type Kept =
    | { kind: 'distribution'; name: string; value: number; unit: 'millisecond'; attributes: Record<string, string | boolean> }
    | { kind: 'issue'; message: string; fingerprint: string[]; extra: { at: string; steps: string } };

export function keepOpening(opening: Opening, keep: (kept: Kept) => void): void {
    const of = { 'element.id': opening.id, 'element.title': opening.title };
    keep({ kind: 'distribution', name: 'element.opening', value: opening.tookMs, unit: 'millisecond', attributes: { ...of, 'opening.over': opening.over } });
    for (const step of opening.steps) {
        keep({ kind: 'distribution', name: 'element.opening.step', value: step.toMs - step.fromMs, unit: 'millisecond', attributes: { ...of, 'opening.step': step.what } });
    }
    if (!opening.over) return;
    keep({
        kind: 'issue',
        message: `${opening.title} took ${opening.tookMs}ms to open`,
        fingerprint: ['element.opening.over', opening.id],
        extra: { at: opening.at, steps: opening.steps.map(step => `${step.what} ${step.fromMs}–${step.toMs}`).join(', ') },
    });
}

/** Where an opening goes: Sentry, as a metric, and an issue when over. */
export function openingLeaves(opening: Opening): void {
    keepOpening(opening, (kept) => {
        if (kept.kind === 'distribution') Sentry.metrics.distribution(kept.name, kept.value, { unit: kept.unit, attributes: kept.attributes });
        else Sentry.captureMessage(kept.message, { level: 'error', fingerprint: kept.fingerprint, extra: kept.extra });
    });
}
