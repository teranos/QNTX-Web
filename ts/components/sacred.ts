/**
 * The Sacred Error's one render (teranos/sacred-error), mounted in the flow of a log.
 */

// "YES, TAKE SACRED-ERROR'S OWN RENDER"

// The render draws itself at the cursor a failure carries, and leaves placing
// to its host where no cursor fired it. A log is such a host: each failure sits
// in the flow, in the order the log gives it.

import { define, type SacredErrorElement } from 'sacred-error/element';
import { from, type Context, type SacredError, type What } from 'sacred-error';

export type { SacredError };

// "i want A2UI typed sacred error throught the call chain from where it starts to whre it ends in line gwith ground error philosphy and how its done everywhere eles"
// 「[Opus 5.5] The page, as the layer that makes Errors (sacred-error's from): what it finds is made here, and」
// 「[Opus 5.5] what another layer answered is received here. The id, the time and the source are sacred-error's.」
export const here = from('qntx-web');

const made = new Map<string, SacredError>();

/**
 * 「[Opus 5.5] The Error of one failure the page was told of, made once: drawn again, it is the same Error,」
 * 「[Opus 5.5] so it is one element that is moved and not drawn anew. `names` is what names that failure.」
 */
export function madeOnce(names: string, what: What): SacredError {
    // 「[Opus 5.5] The same failure saying something else is another Error, and drawn as one.」
    const key = JSON.stringify([names, what]);
    let error = made.get(key);
    if (!error) {
        // 「[Opus 5.5] Where it was found is the line that asked for it, not this one.」
        const found = new Error().stack?.split('\n')[2]?.trim().replace(/^at /, '');
        error = here.make(found ? { ...what, location: found } : what);
        made.set(key, error);
    }
    return error;
}

/**
 * One failure through the one render. Dismissing hides it and destroys
 * nothing, and the log it stays in is where it is brought back from.
 */
export function sacredEntry(error: SacredError): HTMLElement {
    define();
    const entry = document.createElement('div');
    entry.className = 'sacred-entry';

    const block = document.createElement('sacred-error') as SacredErrorElement;
    block.error = error;
    // A hidden block is pressed only by the press that dismissed it: that press is the render's own.
    block.addEventListener('click', (e) => { if (block.hidden) e.stopPropagation(); });

    const back = document.createElement('button');
    back.className = 'sacred-back';
    back.textContent = `dismissed: ${error.title}. Bring it back`;
    back.hidden = true;
    block.addEventListener('dismissed', () => { back.hidden = false; });
    back.addEventListener('click', (e) => {
        e.stopPropagation();
        block.hidden = false;
        back.hidden = true;
    });

    entry.append(block, back);
    return entry;
}

/**
 * 「[Opus 5.5] An Error's whole chain as text, in the lines sacred-error's render draws it (sacred-error src/element.ts」
 * 「[Opus 5.5] #draw): what the error element shows and what its copy copies.」
 */
export function chainOf(error: SacredError): string {
    const lines = [`error: ${error.title}`, `why:   ${error.why}`];
    const where = [error.context.surface, error.context.region].filter(Boolean).join(' · ');
    if (where) lines.push(`where: ${where}`);
    if (error.location) lines.push(`at:    ${error.location}`);
    if (error.trace && error.trace.length > 0) lines.push('trace:', ...error.trace.map(step => `  ${step}`));
    if (error.raw) lines.push(`raw:   ${error.raw}`);
    if (error.requires_reload) lines.push('the module is dead — reload to continue');
    return lines.join('\n');
}

/**
 * An API error as its turn says it (server/transcripts.go turnOf): which
 * error, a colon, and what Claude Code wrote of it, whole. 「[Opus 5.5] Made once for the turn it names.」
 */
export function apiError(id: string, at: string, said: string, context: Context): SacredError {
    const colon = said.indexOf(': ');
    return madeOnce(`${id}@${at}`, {
        severity: 'error',
        context,
        title: colon < 0 ? said : said.substring(0, colon),
        why: colon < 0 ? '' : said.substring(colon + 2),
    });
}
