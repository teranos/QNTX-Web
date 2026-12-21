/**
 * GitHub Element — the node's GitHub (ADR-043).
 */

// "to disable it on the Node entirely"
// "to see which namespaces have it enabled and if their auth is correct, and wheter is comes from them setting an access token or via OAuth (Oauth path doesnt exist yet, but will)"

// Plain window, reached from ⍟ by ROOT, like Mail. One section per sigil of the
// github signum: the node's switch, each namespace's token, and at the bottom
// the Actions runner. Asked on open and after each press; nothing polls.

import type { Element } from '@teranos/elements';
import { createTable, pressFrom, tray } from '@teranos/elements';
import { openElement } from './sidebar.ts';
import { askTheNode } from './audience';
import { fetchProviders, renderCeremony } from './ceremony';
import { apiFetch, apiJson } from './client';
import { jsonBody } from './http-utils';
import { refusal } from './self-person';
import { log, SEG } from './logger';
import { stacked } from './table-cell';
import { renderSparklines, windowOf } from './components/sparkline';
import { row, section, cell, said } from './element-parts';

/** GitHub's core rate limit for one namespace's token. */
export interface GitHubRate {
    limit: number;
    remaining: number;
    reset: string;
}

/** One namespace's GitHub, as /api/github gives it. */
export interface GitHubNamespace {
    namespace: string;
    source: string;
    login?: string;
    minted_by: string;
    revoked: boolean;
    auth_ok: boolean;
    auth_error?: string;
    rate?: GitHubRate;
}

/** A plugin build the runner delivered and the node took. */
export interface TakenBuild {
    plugin: string;
    archive: string;
    digest: string;
    at: string;
    changed: boolean;
    /** Landed before the installed build, so not installed over it. */
    older?: boolean;
}

/** The runner as its directory says it is now. */
export interface RunnerStats {
    path: string;
    name: string;
    github_url: string;
    /** One per repository the runner has checked out, by name. */
    workspaces: string[];
    /** When each job the runner ran was last written, oldest first. */
    jobs: string[];
    taken: TakenBuild[];
    /** What of the runner's directory could not be read, and why. */
    unread: string[];
}

/** The runner as the Actions section shows it. */
export interface GitHubRunner {
    path: string;
    enabled: boolean;
    error?: string;
    stats?: RunnerStats;
}

export interface GitHubStatus {
    enabled: boolean;
    namespaces: GitHubNamespace[];
    runner: GitHubRunner;
    /** Whether ROOT generated the App's webhook secret, which opens the webhook's path. */
    webhook: boolean;
    webhook_path: string;
    /** The whole URL to paste into the App's webhook settings. */
    webhook_url: string;
}

/** What generating the App's webhook secret gives, this once. */
export interface GitHubWebhook {
    secret: string;
    url: string;
}

// TODO(forge): The element shows the node's forge as GitHub: its sections, its runner, its webhook. One element for forges, with what is GitHub's alone (the Actions runner) marked as such.
export const ELEMENT_ID = 'github-element';

// server/node_records.go DefaultRunnerPath; the node sends it too, this is for a path it left empty.
const DEFAULT_RUNNER_PATH = '/opt/actions-runner';

/** A time the node sent, to the second, in UTC. */
function fmt(at: string | undefined): string {
    if (!at) return '—';
    return at.slice(0, 19).split('T').join(' ');
}

function pill(text: string, on: boolean): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = `element-pill ${on ? 'element-pill-on' : 'element-pill-off'}`;
    span.textContent = text;
    return span;
}

function errorText(text: string): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'element-error';
    div.textContent = text;
    return div;
}

/** Ask one github sigil. A refusal is thrown in the node's words, for the button to show. */
async function send(path: string, body: Record<string, string>): Promise<void> {
    const response = await apiFetch(path, jsonBody('POST', body));
    if (!response.ok) throw new Error(await refusal(response));
}

/** Where a namespace's token came from, in words. */
export function sourceInWords(source: string): string {
    if (source === 'oauth') return 'OAuth';
    if (source === 'access_token') return 'access token';
    if (source === 'system') return 'system namespace';
    return source;
}

// "i just want something to pop up when i need to login, being ROOT and it being the case tht the Node would really want it"
/** Exported for tests: what the node says of its own GitHub where the system namespace's is refused, or null where nothing is asked. */
export function signInAsked(status: GitHubStatus): string | null {
    const system = status.namespaces.find(ns => ns.namespace === 'system');
    if (!status.enabled || !system || system.auth_ok) return null;
    return system.auth_error || 'the node did not say why its GitHub does not work';
}

/** GitHub's sign-in, as the door draws it. The node keeps ROOT's GitHub as its own once it lands. */
function signIn(host: HTMLElement, reload: () => Promise<void>): void {
    const told = said('');
    const say = (message: string, bad?: boolean) => {
        told.textContent = message;
        told.classList.toggle('element-error', Boolean(bad));
    };
    host.appendChild(told);
    fetchProviders()
        .then(providers => {
            const github = providers.filter(p => p.id === 'github');
            if (github.length === 0) {
                say('this node offers no GitHub sign-in', true);
                return;
            }
            // 「[Opus 5.5] Whatever the ceremony ends in, the node is asked again: still」
            // 「[Opus 5.5] refused, the sign-in is drawn again.」
            return renderCeremony(host, github, say).then(reload, (err: unknown) => {
                log.error(SEG.UI, '[GitHubElement] the GitHub sign-in did not land', err);
                return reload();
            });
        })
        .catch((err: unknown) => say(err instanceof Error ? err.message : String(err), true));
}

/** Exported for tests: whether GitHub is on for the node, the switch, and the sign-in where the node's own GitHub is refused. */
export function renderNode(container: HTMLElement, status: GitHubStatus, reload: () => Promise<void>): void {
    container.innerHTML = '';
    const s = section('Node');
    s.appendChild(row('GitHub:', pill(status.enabled ? 'on' : 'off', status.enabled)));
    const asked = signInAsked(status);
    if (asked) {
        s.appendChild(errorText(asked));
        const sign = document.createElement('div');
        sign.className = 'github-sign-in';
        s.appendChild(sign);
        signIn(sign, reload);
    }
    const actions = document.createElement('div');
    actions.className = 'element-actions';
    const flip = status.enabled
        ? pressFrom({
            id: 'github-node-disable',
            title: 'Disable GitHub on the node',
            again: 'GitHub is off for every namespace',
            does: async () => {
                await send('/api/github/node', { enabled: 'false' });
                await reload();
            },
        })
        : pressFrom({
            id: 'github-node-enable',
            title: 'Enable GitHub on the node',
            does: async () => {
                await send('/api/github/node', { enabled: 'true' });
                await reload();
            },
        });
    actions.appendChild(flip.element);
    s.appendChild(actions);
    container.appendChild(s);
}

/** Exported for tests: the App's webhook, and generating its secret. */
export function renderWebhook(container: HTMLElement, status: GitHubStatus, reload: () => Promise<void>): void {
    const active = status.webhook;
    container.innerHTML = '';
    const s = section('Webhook');
    s.appendChild(row('Webhook:', pill(active ? 'open' : 'none', active)));

    // The URL is the node's to say, so it is pasted and never typed.
    const url = document.createElement('code');
    url.className = 'github-webhook-url';
    url.textContent = status.webhook_url;
    s.appendChild(row('URL:', url));

    const path = document.createElement('input');
    path.type = 'text';
    path.className = 'input github-webhook-path';
    path.value = status.webhook_path;
    path.autocomplete = 'off';
    path.spellcheck = false;
    s.appendChild(row('Path:', path));

    const shown = document.createElement('div');
    const actions = document.createElement('div');
    actions.className = 'element-actions';
    const move = pressFrom({
        id: 'github-webhook-path',
        title: 'Set the path',
        does: async () => {
            await send('/api/github/webhook/path', { path: path.value.trim() });
            await reload();
        },
    });
    actions.appendChild(move.element);
    const generating = async () => {
        const response = await apiFetch('/api/github/webhook', jsonBody('POST', {}));
        if (!response.ok) throw new Error(await refusal(response));
        const made = await response.json() as GitHubWebhook;
        await reload();
        const again = container.querySelector('.github-webhook-shown');
        if (!again) return;
        const madeURL = document.createElement('code');
        madeURL.textContent = made.url;
        again.appendChild(row('URL:', madeURL));
        const secret = document.createElement('code');
        secret.textContent = made.secret;
        again.appendChild(row('Secret:', secret));
        again.appendChild(said('Shown this once: set both in the App’s webhook settings.'));
    };
    // The secret GitHub holds cannot be had back once it is replaced.
    const generate = active
        ? pressFrom({ id: 'github-webhook-secret', title: 'Generate a new secret', again: 'the secret GitHub holds is replaced', irrevocable: true, does: generating })
        : pressFrom({ id: 'github-webhook-secret', title: 'Generate the secret', does: generating });
    actions.appendChild(generate.element);
    s.appendChild(actions);
    shown.className = 'github-webhook-shown';
    s.appendChild(shown);
    container.appendChild(s);
}

/** Whether GitHub accepts the token, and what it said when it did not. */
function auth(ns: GitHubNamespace): HTMLTableCellElement {
    const td = document.createElement('td');
    if (ns.revoked) td.appendChild(pill('revoked', false));
    td.appendChild(pill(ns.auth_ok ? 'ok' : 'refused', ns.auth_ok));
    if (!ns.auth_ok && ns.auth_error) td.appendChild(errorText(ns.auth_error));
    return td;
}

/** Exported for tests: every namespace with a GitHub token. */
export function renderNamespaces(container: HTMLElement, namespaces: GitHubNamespace[]): void {
    container.innerHTML = '';
    const s = section('Namespaces');

    if (namespaces.length === 0) {
        s.appendChild(said('No namespace has a GitHub token.'));
        container.appendChild(s);
        return;
    }

    // "TABLES BEING MAX 4 col": the namespace carries where its token came
    // from, and the login who minted it.
    const table = createTable('github-namespaces', ['Namespace', 'Login', 'Auth', 'Rate'], namespaces.map(ns => {
        const rate = cell(ns.rate ? `${ns.rate.remaining} / ${ns.rate.limit}` : '—');
        if (ns.rate) rate.title = `resets ${fmt(ns.rate.reset)} UTC`;
        return {
            cells: [
                stacked(ns.namespace, sourceInWords(ns.source)),
                stacked(ns.login || '—', `minted by ${ns.minted_by}`),
                auth(ns),
                rate,
            ] as const,
        };
    }));
    s.appendChild(table);
    container.appendChild(s);
}

// "ROOT will determine what GitHub integration is active there, either system or have the namespace take responsibility"
/**
 * 「[Opus 5.5] A switch and not a button: both ends are written on it and the knob sits on」
 * 「[Opus 5.5] the one in effect, so what it says is never mistaken for what it would do.」
 */
function fromSwitch(name: string, fromSystem: boolean, reload: () => Promise<void>): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'github-from';
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.id = `github-from-${name}`;
    sw.className = 'github-from-switch';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(fromSystem));
    sw.setAttribute('aria-label', `${name} spends the system’s GitHub`);
    for (const [text, on] of [['System’s', fromSystem], ['Its own', !fromSystem]] as const) {
        const end = document.createElement('span');
        end.className = 'github-from-end';
        end.dataset.on = String(on);
        end.textContent = text;
        sw.appendChild(end);
    }
    wrap.appendChild(sw);
    sw.addEventListener('click', () => {
        if (sw.disabled) return;
        sw.disabled = true;
        wrap.querySelector('.element-error')?.remove();
        send('/api/github/from', { namespace: name, from: fromSystem ? 'namespace' : 'system' })
            .then(reload)
            .catch((err: unknown) => {
                sw.disabled = false;
                wrap.appendChild(errorText(err instanceof Error ? err.message : String(err)));
            });
    });
    return wrap;
}

/** Exported for tests: per namespace the node serves, which GitHub it spends, and the switch that changes it. */
export function renderFrom(container: HTMLElement, served: string[], namespaces: GitHubNamespace[], reload: () => Promise<void>): void {
    container.innerHTML = '';
    const s = section('From');
    const sources = new Map(namespaces.map(ns => [ns.namespace, ns.source]));
    for (const name of served.filter(n => n !== 'system')) {
        s.appendChild(row(`${name}:`, fromSwitch(name, sources.get(name) === 'system', reload)));
    }
    container.appendChild(s);
}

/** The builds the runner delivered and the node took, newest as the runner kept them. */
function takenTable(taken: TakenBuild[]): HTMLElement {
    if (taken.length === 0) return said('No build taken yet.');
    // "TABLES BEING MAX 4 col": the plugin carries the archive it came in.
    const table = createTable('github-taken', ['When', 'Plugin', 'Digest', 'Changed'], taken.map(t => ({
        cells: [
            cell(fmt(t.at), 'element-time'),
            stacked(t.plugin, t.archive),
            cell(t.digest),
            cell(t.changed ? 'yes' : t.older ? 'no, older than installed' : 'no'),
        ] as const,
    })));
    return table;
}

// An external link: the underline says it leaves QNTX.
function outside(url: string): string | HTMLElement {
    if (!url) return '—';
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = url;
    return a;
}

/** Exported for tests: the runner's path, its switch, why it is not watched, and its stats. */
export function renderActions(container: HTMLElement, runner: GitHubRunner, reload: () => Promise<void>): void {
    container.innerHTML = '';
    const s = section('Actions');

    const path = document.createElement('input');
    path.type = 'text';
    path.className = 'input github-runner-path';
    path.value = runner.path || DEFAULT_RUNNER_PATH;
    path.placeholder = DEFAULT_RUNNER_PATH;
    path.autocomplete = 'off';
    path.spellcheck = false;
    s.appendChild(row('Runner path:', path));
    s.appendChild(row('Runner:', pill(runner.enabled ? 'on' : 'off', runner.enabled)));

    const actions = document.createElement('div');
    actions.className = 'element-actions';
    const toggle = pressFrom({
        id: 'github-runner',
        title: runner.enabled ? 'Turn the runner off' : 'Turn the runner on',
        does: async () => {
            await send('/api/github/runner', { path: path.value.trim(), enabled: String(!runner.enabled) });
            await reload();
        },
    });
    actions.appendChild(toggle.element);
    s.appendChild(actions);

    if (runner.error) s.appendChild(errorText(runner.error));

    if (runner.enabled && runner.stats) {
        const st = runner.stats;
        s.appendChild(row('Name:', st.name || '—'));
        s.appendChild(row('GitHub:', outside(st.github_url)));
        s.appendChild(row('Workspaces:', st.workspaces.length > 0 ? st.workspaces.join(', ') : 'none'));
        // "so we see it over time"
        const jobs = st.jobs.map(at => Date.parse(at));
        const over = document.createElement('div');
        over.className = 'github-runner-jobs';
        renderSparklines(over, 'Jobs', [{ name: st.name || st.path, times: jobs }], windowOf(jobs));
        s.appendChild(over);
        s.appendChild(takenTable(st.taken));
        // What the stats above leave out, because it could not be read.
        for (const why of st.unread) s.appendChild(errorText(why));
    }

    container.appendChild(s);
}

/** A section the node did not answer for says what it said instead. */
function refused(container: HTMLElement, err: unknown): void {
    const message = `the node did not say its GitHub: ${err instanceof Error ? err.message : String(err)}`;
    log.error(SEG.UI, `[GitHubElement] ${message}`, err);
    container.innerHTML = '';
    container.appendChild(errorText(message));
}

/** Exported for tests: ask the node once and draw every section from its answer. */
export async function load(node: HTMLElement, namespaces: HTMLElement, actions: HTMLElement, webhook?: HTMLElement, from?: HTMLElement): Promise<void> {
    const reload = () => load(node, namespaces, actions, webhook, from);
    try {
        const status = await apiJson<GitHubStatus>('/api/github');
        renderNode(node, status, reload);
        if (webhook) renderWebhook(webhook, status, reload);
        renderNamespaces(namespaces, status.namespaces);
        renderActions(actions, status.runner, reload);
        if (from) await loadFrom(from, status.namespaces, reload);
    } catch (err: unknown) {
        refused(node, err);
        namespaces.innerHTML = '';
        actions.innerHTML = '';
        if (webhook) webhook.innerHTML = '';
        if (from) from.innerHTML = '';
    }
}

// Who this is for: whoever reaches these (audience.ts).
export const needs = ['/api/github'] as const;

/** The From section, from the namespaces the node serves; a node that keeps none says why there. */
async function loadFrom(from: HTMLElement, namespaces: GitHubNamespace[], reload: () => Promise<void>): Promise<void> {
    const response = await apiFetch('/api/namespaces');
    if (!response.ok) {
        from.innerHTML = '';
        from.appendChild(errorText(`the node did not say its namespaces: ${await refusal(response)}`));
        return;
    }
    const listed = await response.json() as { namespaces: { name: string }[] };
    renderFrom(from, listed.namespaces.map(ns => ns.name), namespaces, reload);
}

export function createGitHubElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'GitHub',
        symbol: '⎇',
        renderContent: () => {
            const content = document.createElement('div');
            content.className = 'github-element-content';
            content.style.display = 'flex';
            content.style.flexDirection = 'column';
            content.style.gap = '8px';
            content.style.padding = '12px';

            const node = document.createElement('div');
            const webhook = document.createElement('div');
            const namespaces = document.createElement('div');
            const from = document.createElement('div');
            const actions = document.createElement('div');
            node.appendChild(said('Loading the node’s GitHub…'));
            content.appendChild(node);
            content.appendChild(webhook);
            content.appendChild(namespaces);
            content.appendChild(from);
            content.appendChild(actions);

            void load(node, namespaces, actions, webhook, from);
            return content;
        },
    };
}

/** Opens the GitHub element where whoever is looking reaches it and the node's own GitHub is refused. */
export async function openWhereSignInIsAsked(): Promise<void> {
    try {
        const reached = await askTheNode([...needs]);
        if (!needs.every(path => reached.includes(path))) return;
        const status = await apiJson<GitHubStatus>('/api/github');
        if (!signInAsked(status)) return;
        if (!tray.has(ELEMENT_ID)) tray.add(createGitHubElement());
        tray.open(ELEMENT_ID);
    } catch (err: unknown) {
        log.error(SEG.UI, '[GitHubElement] could not ask whether the node wants GitHub signed in again', err);
    }
}

/** Opens the GitHub element. Called from ⍟, for ROOT. */
export function openGitHubElement(): void {
    openElement(ELEMENT_ID);
}
