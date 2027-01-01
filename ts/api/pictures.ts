/**
 * 「[Opus 5.6] A picture's bytes, from the node.」
 */

import { apiFetch } from '../client/http';
import { failedAnswer } from '../http-utils';

/** By the name they have, sha256:<hex>, or by a file's id with its extension. */
export async function pictureBytes(name: string, signal: AbortSignal): Promise<Blob> {
    const path = `/api/files/${name}`;
    const response = await apiFetch(path, { signal });
    if (!response.ok) throw failedAnswer(path, response.status, await response.text());
    return await response.blob();
}
