/**
 * HTTP transport — apiFetch with connectivity reporting.
 *
 * Imports directly from sibling modules (url, connectivity).
 * No circular imports — all dependencies are leaf modules.
 */

import { backendUrl } from './url';
import { connectivity } from './connectivity';
import { bearing } from './session';
import { failedAnswer } from '../http-utils';

export { failedAnswer };

/**
 * Fetch + assertOk + JSON parse in one call.
 * Use apiFetch directly when you need the raw Response
 * (streaming, text responses, status-specific branching).
 */
export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await apiFetch(path, init);
    if (!response.ok) {
        const body = await response.text().catch((err: unknown) => `(unreadable body: ${err})`);
        throw failedAnswer(path, response.status, body || response.statusText);
    }
    return await response.json() as T;
}


// 「[Opus 5.5] One answer as this page saw it: the path asked, its status, when it was asked (performance.now()),」
// 「[Opus 5.5] the milliseconds until its headers arrived, and what the node said it took (Server-Timing node;dur), or null.」
export interface Answered { path: string; status: number; asked: number; ms: number; node: number | null }

const listening = new Set<(answered: Answered) => void>();

/** Hear every answer apiFetch receives from here on; what it gives back stops hearing. */
export function onAnswered(listener: (answered: Answered) => void): () => void {
    listening.add(listener);
    return () => { listening.delete(listener); };
}

function heard(answered: Answered): void {
    for (const listener of listening) listener(answered);
}

/** The node's own milliseconds in a Server-Timing header (node;dur=<ms>), or null when it said none. */
export function nodeTook(header: string | null): number | null {
    for (const metric of (header ?? '').split(',')) {
        const [name, ...params] = metric.trim().split(';');
        if (name !== 'node') continue;
        for (const param of params) {
            const [key, value] = param.trim().split('=');
            if (key === 'dur' && value !== undefined && Number.isFinite(Number(value))) return Number(value);
        }
    }
    return null;
}

/**
 * Fetch wrapper that uses backend URL. It reports what it saw, never what it
 * worked out: a response arriving means the node was reachable, and a 401 means
 * the node said you are not signed in.
 */
export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
    const url = backendUrl() + path;
    // credentials: 'include' ensures cookies are sent on cross-origin requests
    // (dev mode: frontend on :8826, backend on :8776 — different origin, same site)
    // An app is another site and gets no cookie back; it holds its session
    // and presents it as a bearer instead.
    const fetchInit: RequestInit = { credentials: 'include', ...init, headers: bearing(init?.headers) };
    const asked = performance.now();
    return fetch(url, fetchInit).then(
        response => {
            heard({ path, status: response.status, asked, ms: performance.now() - asked, node: nodeTook(response.headers.get('Server-Timing')) });
            connectivity.reportReachable();
            // A status that is not 401 says nothing about who you are. Reading
            // it as "signed in" made a 500 report an identity, which is how a
            // node that could not read a credential showed you as logged in.
            if (response.status === 401 && !path.startsWith('/auth/')) {
                connectivity.reportUnauthenticated();
            }
            return response;
        },
        error => {
            connectivity.reportHttpFailure(url, error);
            throw error;
        }
    );
}
