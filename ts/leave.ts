/**
 * The console is for whoever has the tab open. This is for when nobody does.
 *
 * A third sink teed onto the logger, the way the node's is teed onto its
 * global logger (docs/sentry.md). No call site says Sentry, no module imports
 * this but the logger, and turning it off is one empty string: the DSN the
 * deploy handed the build, or nothing.
 *
 * "we are missing a lot of observability here"
 */

import { failed, line, report } from 'sacred-error/report';
import { everyMs } from './trace-every';

/** What the build stamped into the page. build.ts writes both. */
interface Stamped {
    __SENTRY_DSN__?: string;
    __BACKEND_URL__?: string;
    location?: { origin: string };
    __QNTX_WEB_BUILD__?: { commit: string; build_time: string; web: string; version?: string };
}

export interface Leaving {
    dsn: string;
    release: string;
    /** 「[Opus 5.5] The node the page answers to, as a DSN: its errors go there first, kept as qntx-web.」 */
    node: string;
}

// "so what if that dsn is our own node, and it forwards?"
// "no, im saying, it sits next to it, as a 2nd dsn, and we still send to sentry if we cant send to the node"
// "And a lot, if not most of it is operational noise or bad handling of a node that is expected to go down frequently"
/**
 * 「[Opus 5.5] QNTX's ix/sentry on the page's node (client/url.ts backendUrl), sending as qntx-web. Every」
 * 「[Opus 5.5] page Error went to Sentry, none to the node: on 2026-12-11 the page's "Load failed」
 * 「[Opus 5.5] (api.q.sbvh.nl)" alone was 110 Sentry events while the node restarted. With a node, an Error」
 * 「[Opus 5.5] it refuses waits out a restart (sacred-error's RESTART), and Sentry gets it only when the node」
 * 「[Opus 5.5] stays gone. Empty where no node is named.」
 */
export function nodeOf(stamped: Stamped): string {
    const base = stamped.__BACKEND_URL__?.trim() || stamped.location?.origin || '';
    let at: URL;
    try {
        at = new URL(base);
    } catch {
        return '';
    }
    if (at.protocol !== 'https:' && at.protocol !== 'http:') return '';
    at.username = 'qntx-web';
    at.pathname = at.pathname.replace(/\/$/, '') + '/ix/sentry/1';
    return at.toString();
}

/**
 * Whether anything leaves, and under which release. Null is off: no DSN was
 * handed to the build, so every call below is a method on a client that does
 * not exist and discards it.
 */
export function leavingFrom(stamped: Stamped): Leaving | null {
    const dsn = stamped.__SENTRY_DSN__?.trim() ?? '';
    if (!dsn) return null;
    return { dsn, release: stamped.__QNTX_WEB_BUILD__?.web ?? 'unknown', node: nodeOf(stamped) };
}

/** One trace in ten minutes, in milliseconds. */
const TRACE_EVERY_MS = 600000;

/** Starts the client, once, before anything else runs. Off is a no-op. */
export function leave(stamped: Stamped): Leaving | null {
    const going = leavingFrom(stamped);
    if (!going) return null;
    const sampleTrace = everyMs(TRACE_EVERY_MS, () => Date.now());
    report({
        node: going.node,
        dsn: going.dsn,
        release: going.release,
        // The page says which door it is; a hostname is the deployment.
        environment: window.location.hostname,
        // "Let's say per 10 min": a trace is sampled once in ten minutes. A
        // trace that is part of a sampled one goes with it.
        sampleTrace,
    });
    return going;
}

export type Level = 'debug' | 'info' | 'warn' | 'error';

/** The error among what was logged, if one was. It goes out as an error. */
function errorIn(args: unknown[]): Error | null {
    for (const a of args) if (a instanceof Error) return a;
    return null;
}

/**
 * One logger line, leaving. Every line at info and above is a log item in
 * the stream, as it was written, with its context as an attribute. At error
 * it becomes two things, as on the node: the log line, and an issue. The issue
 * carries the error itself when one was on the line, so it has its stack.
 */
export function left(level: Level, context: string, message: string, args: unknown[]): void {
    if (level === 'debug') return;
    const attrs = { context, ...attributesOf(args) };
    line(level, message, attrs);
    if (level !== 'error') return;
    const err = errorIn(args);
    if (err) {
        failed(err, context, { message, ...attrs });
    } else {
        failed(`[${context}] ${message}`, context, attrs);
    }
}

/**
 * The rest of the line, keyed by position. A log attribute is a string, a
 * number or a boolean; anything else goes as what JSON makes of it, and an
 * Error as its message, since its stack rides the issue.
 */
function attributesOf(args: unknown[]): Record<string, string | number | boolean> {
    const attrs: Record<string, string | number | boolean> = {};
    args.forEach((a, i) => {
        const key = String(i);
        if (typeof a === 'string' || typeof a === 'number' || typeof a === 'boolean') attrs[key] = a;
        else if (a instanceof Error) attrs[key] = String(a);
        else attrs[key] = JSON.stringify(a) ?? String(a);
    });
    return attrs;
}
