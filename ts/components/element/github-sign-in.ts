/**
 * 「[Opus 5.5] Whether the node's own GitHub asks ROOT to sign in again: the system」
 * 「[Opus 5.5] namespace's token does not work. What the node said is what is shown.」
 */

export interface GitHubNamespaceStatus {
    namespace?: string;
    auth_ok?: boolean;
    auth_error?: string;
}

export interface GitHubStatus {
    enabled?: boolean;
    namespaces?: GitHubNamespaceStatus[];
}

const NODE_NAMESPACE = 'system';

/** What the node said of its own GitHub not working; null where it works or is off. */
export function signInAsked(status: GitHubStatus): string | null {
    if (!status.enabled) return null;
    const own = (status.namespaces ?? []).find(n => n.namespace === NODE_NAMESPACE);
    if (!own || own.auth_ok) return null;
    return own.auth_error || 'the node did not say why its GitHub does not work';
}
