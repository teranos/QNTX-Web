/**
 * 「[Opus 5.5] GitHub Element — the node's own GitHub sign-in no longer works.」
 *
 * 「[Opus 5.5] Asked once each time the app opens: where the node's GitHub (its system」
 * 「[Opus 5.5] namespace) answers that its token does not work, this opens with what the」
 * 「[Opus 5.5] node said, and the GitHub sign-in that gives the node a fresh one. Signed in」
 * 「[Opus 5.5] and working again, it leaves the tray.」
 */

import { apiFetch } from '../../client';
import { fetchProviders, renderCeremony, type ProviderDescription } from '../../ceremony';
import { copyable } from '../../copyable';
import { log, SEG } from '../../logger';
import { tray } from '@teranos/elements';
import type { Element } from '@teranos/elements';
import { signInAsked, type GitHubStatus } from './github-sign-in';

const GITHUB_ELEMENT_ID = 'github-sign-in';

async function askedNow(): Promise<string | null> {
    const response = await apiFetch('/api/github');
    if (!response.ok) throw new Error(`the node did not say how its GitHub is: /api/github answered ${response.status} ${response.statusText}`);
    return signInAsked(await response.json() as GitHubStatus);
}

function renderGitHubContent(said: string): HTMLElement {
    const container = document.createElement('div');
    container.className = 'element-content';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.gap = '8px';
    container.style.padding = '10px 12px';
    container.style.color = 'var(--text-on-dark)';

    const header = document.createElement('div');
    header.textContent = 'Sign in with GitHub again';

    const why = document.createElement('pre');
    why.style.margin = '0';
    why.style.whiteSpace = 'pre-wrap';
    why.style.fontFamily = 'var(--font-mono)';
    why.style.color = '#e06060';
    why.textContent = said;
    copyable(why);

    const sign = document.createElement('div');
    const status = document.createElement('div');
    status.style.fontFamily = 'var(--font-mono)';
    const say = (message: string, bad?: boolean): void => {
        status.textContent = message;
        status.style.color = bad ? '#e06060' : 'var(--text-secondary)';
    };

    container.append(header, why, sign, status);

    const told = (err: unknown): string => err instanceof Error ? err.message : String(err);

    // 「[Opus 5.5] The ceremony takes its form away as it finishes, so whatever the node」
    // 「[Opus 5.5] says after, short of its GitHub working, the sign-in is drawn again.」
    function offer(github: ProviderDescription[]): void {
        sign.replaceChildren();
        renderCeremony(sign, github, say)
            .then(async () => {
                const still = await askedNow();
                if (still === null) {
                    tray.remove(GITHUB_ELEMENT_ID);
                    return;
                }
                why.textContent = still;
                say('signed in, and the node still says its GitHub does not work', true);
                offer(github);
            })
            .catch((err: unknown) => {
                say(told(err), true);
                offer(github);
            });
    }

    fetchProviders()
        .then(providers => {
            const github = providers.filter(p => p.id === 'github');
            if (github.length === 0) {
                say('this node offers no GitHub sign-in', true);
                return;
            }
            offer(github);
        })
        .catch((err: unknown) => say(told(err), true));

    return container;
}

/**
 * 「[Opus 5.5] Ask the node whether its GitHub works; where it does not, put this in the」
 * 「[Opus 5.5] tray and open it. Called once as the app opens.」
 */
export async function askForGitHubAgain(): Promise<void> {
    let said: string | null;
    try {
        said = await askedNow();
    } catch (err) {
        log.warn(SEG.ELEMENT, '[GitHubElement] The node was not asked about its GitHub', err);
        return;
    }
    if (said === null) return;
    const item: Element = {
        id: GITHUB_ELEMENT_ID,
        title: 'GitHub',
        color: '#e06060',
        renderContent: () => renderGitHubContent(said),
    };
    if (!tray.has(GITHUB_ELEMENT_ID)) tray.add(item);
    tray.open(GITHUB_ELEMENT_ID);
}
