/**
 * 「[Opus 5.6] What stands behind an attestation: who said it, how it came here and when.」
 */

import type { Attestation } from '../../generated/proto/plugin/grpc/protocol/atsstore';
import { parseAttributes } from './attestation-attrs';

/** 「[Opus 5.6] The source of a line that came as a UCAN (QNTX, ats/ucan).」 */
const CARRIED = 'ucan';

/**
 * 「[Opus 5.6] A line each, as text: what an attestation says of itself is its writer's, and is never read as HTML.」
 *
 * 「[Opus 5.6] A line that came as a UCAN has three who: the key that signed it, who brought it, and the node that」
 * 「[Opus 5.6] took it in and signed its own copy. That last one is not its signer, and is not called that.」
 */
export function metaFrom(attestation: Attestation): HTMLElement[] {
    const attrs = parseAttributes(attestation);
    const said = (name: string): string => typeof attrs?.[name] === 'string' ? attrs[name] as string : '';
    const carried = attestation.source === CARRIED;
    const lines: HTMLElement[] = [];
    const line = (text: string, color = ''): void => {
        const el = document.createElement('div');
        el.textContent = text;
        el.style.color = color;
        lines.push(el);
    };

    if (attestation.actors && attestation.actors.length > 0) {
        line(`${carried ? 'signed by' : 'actors'}: ${attestation.actors.join(', ')}`, carried ? SIGNER : '');
    }
    if (carried && said('brought_by')) {
        line(`brought by: ${said('brought_by')}`);
    }
    if (carried && attestation.signer_did) {
        line(`taken in by: ${attestation.signer_did}`);
    }
    if (attestation.source) {
        const version = said('source_version');
        line(version ? `source: ${attestation.source} ${version}` : `source: ${attestation.source}`);
    }
    if (attestation.timestamp) {
        line(`${carried ? 'brought' : 'timestamp'}: ${formatTimestamp(attestation.timestamp)}`);
    }
    if (attestation.created_at) {
        line(`created: ${formatTimestamp(attestation.created_at)}`);
    }
    if (!carried && attestation.signer_did) {
        line(`signer: ${attestation.signer_did}`, SIGNER);
    }
    if (attestation.signature && attestation.signature.length > 0) {
        line(`signature: ${attestation.signature.length} bytes`);
    }
    if (attestation.id) {
        line(`id: ${attestation.id}`);
    }
    return lines;
}

/**
 * 「[Opus 5.6] The handle under a title bar, and what it opens. They stand beside each other: nothing in an element is」
 * 「[Opus 5.6] wider than what it is in, and in the handle that is a letter a line.」
 */
export function metaPanel(attestation: Attestation): HTMLElement[] {
    const lines = metaFrom(attestation);
    if (lines.length === 0) return [];
    const pill = document.createElement('div');
    pill.className = 'as-meta-pill';
    const popover = document.createElement('div');
    popover.className = 'meta-popover as-meta-popover';
    popover.append(...lines);
    return [pill, popover];
}

/** Cyan, between green and purple. */
const SIGNER = '#00d4aa';

function formatTimestamp(value: unknown): string {
    if (!value) return 'N/A';
    try {
        if (typeof value === 'string') {
            return new Date(value).toLocaleString(undefined, { hour12: false });
        }
        if (typeof value === 'number') {
            // 「[Opus 5.6] Unix seconds or milliseconds — if < 1e12, assume seconds」
            const ms = value < 1e12 ? value * 1000 : value;
            return new Date(ms).toLocaleString(undefined, { hour12: false });
        }
        return String(value);
    } catch (notADate) {
        return String(value);
    }
}
