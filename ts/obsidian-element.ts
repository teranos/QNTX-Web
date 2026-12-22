/**
 * Obsidian Element — a vault's folders, each bindable to a folder of a
 * repository, and what each bound folder is now (ADR-049).
 */

// "you would think there would be a Obsidian Element to make it a bit easier"
// "and i guess i want to do the docs tracking in that Element as well"

// IMPLEMENTME: the vault's theme. The box syncs it (.obsidian/appearance.json names
// Blackbird, its CSS under .obsidian/themes); the element does not read it yet.

import type { Element } from '@teranos/elements';
import { pressFrom, switchFrom } from '@teranos/elements';
import { openElement } from './sidebar.ts';
import { apiFetch, apiJson } from './client';
import { jsonBody } from './http-utils';
import { refusal } from './self-person';
import { log, SEG } from './logger';

/** One vault, as /api/vault gives it. */
export interface Vault {
    name: string;
    path: string;
    /** Each folder it holds, as host/path@branch:path=place (github.com/owner/repo@main:docs=Notes), place being where in the vault it is. */
    folders: string[];
    /** What still stands before its folders work: its copy not on the box at path (#1091). Empty is nothing. */
    setup?: string;
}

/** What one bound folder is now, as /api/vault/states gives it. */
export interface FolderState {
    folder: string;
    place: string;
    /** changes and unchanged are a folder that sends: its branch holds what the default branch does not, or nothing more. */
    state: 'active' | 'disabled' | 'invalid' | 'changes' | 'unchanged';
    why: string;
    /** The branch the folder sends to, and its open pull request; empty when it sends nothing. */
    branch: string;
    pull: string;
}

/** What a state says when hovered. */
export function stateSays(state: FolderState): string {
    switch (state.state) {
        case 'invalid': return `Invalid: ${state.why}`;
        case 'changes': return `PR has changes (${state.branch})`;
        case 'unchanged': return `PR has no changes (${state.branch})`;
        default: return state.state;
    }
}

/** A user or organization the App is installed on, as /api/vault/owners gives it. */
export interface Owner {
    login: string;
    type: string;
    /** GitHub's id: 64 bits, so text in JSON. */
    installation: string;
}

const ELEMENT_ID = 'obsidian-element';

// "the real story should not have to depend on having claude already setup in the system"

// 1.0.0 BLOCKER (#1091): a vault is set up on the box by hand, not from here.

// "make the notices much smallert and say much less"
// "the real claim is one thing"
// "its nto set up yet"
/** What the element says while the node keeps no vault. */
export const NOT_SET_UP = 'Not set up yet';

function div(className: string, text = ''): HTMLDivElement {
    const d = document.createElement('div');
    d.className = className;
    d.textContent = text;
    return d;
}

function pick(text: string, onClick: () => void, className = 'obsidian-pick'): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
}

const query = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params).toString()}`;

/** A folder of a repository a vault's folder is being bound to, as far as it has been chosen. */
interface Binding {
    owner?: Owner;
    repo?: string;
    /** The repository folder whose folders are listed, '' being its top. */
    at: string;
    /** The repository folder or file chosen. */
    path?: string;
    /** Whether what was chosen is a file: a note or a story, bound as a note inside the vault's folder. */
    file?: boolean;
    /** The repository's default branch, as the node read it with its folders. */
    branch?: string;
}

// "「[Opus 5.5] in reality its still one story」"

/** Where a file of a repository is placed inside a folder of the vault: by its own name, a story as its note (ADR-049). */
export function notePlaceOf(folder: string, file: string): string {
    let name = file.slice(file.lastIndexOf('/') + 1);
    if (name.endsWith('.feature')) name += '.md';
    return folder ? `${folder}/${name}` : name;
}

/** Everything the element shows of one vault. */
export interface View {
    vault: Vault;
    dirs: string[];
    states: FolderState[];
}

// "normal view, just the directory listing"
// "left click a dir: - Bind to repository md folder - gh user or orgs, click
// one - see repos, click one - see subdirs, click one"

/** Exported for tests: the vault's folders as a tree, each bound one marked with its state. */
export function renderVault(container: HTMLElement, view: View, reload: () => Promise<void>): void {
    container.innerHTML = '';
    const header = div('obsidian-vault');
    header.append(div('obsidian-vault-name', view.vault.name), div('obsidian-vault-path', view.vault.path));
    if (view.vault.setup) {
        // The key: what the node says still stands before the vault works, read on hover.
        const key = div('obsidian-setup', '⚿ setup');
        key.title = view.vault.setup;
        key.setAttribute('role', 'img');
        key.setAttribute('aria-label', view.vault.setup);
        header.appendChild(key);
    }
    container.appendChild(header);

    const byPlace = new Map(view.states.map(s => [s.place, s]));
    const expanded = new Set<string>();
    let open: string | null = null;
    let binding: Binding | null = null;

    const tree = div('obsidian-tree');
    const record = div('obsidian-record');
    container.append(tree, record);

    const childrenOf = (place: string) => view.dirs.filter(d => {
        if (place === '') return !d.includes('/');
        return d.startsWith(place + '/') && !d.slice(place.length + 1).includes('/');
    });

    // 「[Opus 5.5] Each note bound directly in a folder: a bound place that is no folder of the vault.」
    const notesIn = (place: string) => [...byPlace.keys()].filter(bound => {
        if (view.dirs.includes(bound)) return false;
        const at = bound.lastIndexOf('/');
        return (at === -1 ? '' : bound.slice(0, at)) === place;
    }).sort();

    // The node's own refusal (server/vault.go): no place is another's or inside it.
    const clash = (place: string): string | null => {
        for (const other of byPlace.keys()) {
            if (other !== place && (place.startsWith(other + '/') || other.startsWith(place + '/'))) {
                return `${other} and ${place} are one place in the vault, or one holds the other`;
            }
        }
        return null;
    };

    // Each bound place under a folder.
    const holds = (place: string) => [...byPlace.keys()].filter(bound => bound.startsWith(place + '/')).sort();

    const draw = () => {
        tree.innerHTML = '';
        tree.appendChild(level(''));
        record.innerHTML = '';
        record.appendChild(div('obsidian-record-title', 'What the node keeps'));
        if (view.vault.folders.length === 0) record.appendChild(div('obsidian-folder', 'No folder is bound yet.'));
        for (const folder of view.vault.folders) record.appendChild(div('obsidian-folder', folder));
    };

    const level = (parent: string): HTMLUListElement => {
        const ul = document.createElement('ul');
        for (const place of childrenOf(parent)) {
            const li = document.createElement('li');
            const kids = childrenOf(place).length > 0 || notesIn(place).length > 0;
            // "all per dir bdingings to repo need to be visible at all times"
            const holdsBound = [...byPlace.keys()].some(bound => bound.startsWith(place + '/'));
            const opened = holdsBound || expanded.has(place);
            const row = div('obsidian-row' + (open === place ? ' open' : ''));
            row.dataset.place = place;
            const twist = pick(kids ? (opened ? '▾' : '▸') : '', () => {
                if (expanded.has(place)) expanded.delete(place); else expanded.add(place);
                draw();
            }, 'obsidian-twist');
            twist.disabled = !kids || holdsBound;
            const name = pick(place.slice(place.lastIndexOf('/') + 1), () => {
                open = open === place ? null : place;
                binding = null;
                draw();
            }, 'obsidian-name');
            row.append(twist, name);
            const state = byPlace.get(place);
            if (state) marked(row, state);
            li.appendChild(row);
            if (open === place) li.appendChild(panel(place));
            if (kids && opened) li.appendChild(level(place));
            ul.appendChild(li);
        }
        // 「[Opus 5.5] A bound note is a row in its folder, as a bound folder is.」
        for (const note of notesIn(parent)) {
            const li = document.createElement('li');
            const row = div('obsidian-row obsidian-note' + (open === note ? ' open' : ''));
            row.dataset.place = note;
            const name = pick(note.slice(note.lastIndexOf('/') + 1), () => {
                open = open === note ? null : note;
                binding = null;
                draw();
            }, 'obsidian-name');
            row.append(div('obsidian-twist'), name);
            marked(row, byPlace.get(note)!);
            li.appendChild(row);
            if (open === note) li.appendChild(panel(note));
            ul.appendChild(li);
        }
        return ul;
    };

    // 「[Opus 5.5] The row is its state's colour, and its dot says nothing until hovered.」
    const marked = (row: HTMLElement, state: FolderState) => {
        const says = stateSays(state);
        row.classList.add(`obsidian-row-${state.state}`);
        row.title = says;
        const dot = div(`obsidian-state obsidian-state-${state.state}`);
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', says);
        const ends = state.folder.slice(0, state.folder.lastIndexOf('='));
        row.append(div('obsidian-bound', `⇄ ${ends}`), dot);
    };

    // "i dont want that to be automatically opted in,"
    // "and i want to set what the name of the branch would be in the obsidian element in the binding."
    const sending = (place: string, state: FolderState): HTMLDivElement => {
        const s = div('obsidian-sending');
        const send = (branch: string) => async () => {
            const response = await apiFetch('/api/vault/send', jsonBody('POST', { name: view.vault.name, place, branch }));
            if (!response.ok) throw new Error(await refusal(response));
            await reload();
        };
        if (state.branch) {
            const says = div('obsidian-folder', `Sends the vault's changes to ${state.branch}`);
            s.appendChild(says);
            if (state.pull) {
                const link = document.createElement('a');
                link.className = 'obsidian-pull';
                link.href = state.pull;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = state.pull;
                s.appendChild(link);
            }
            const stop = pressFrom({ id: `obsidian-stop-${view.vault.name}-${place}`, title: 'Stop sending', does: send('') });
            s.appendChild(stop.element);
            return s;
        }
        s.appendChild(div('obsidian-folder', "Sends nothing back. To send the vault's changes to a branch, with a pull request kept open:"));
        const row = div('obsidian-actions');
        const name = document.createElement('input');
        name.type = 'text';
        name.className = 'input obsidian-branch';
        name.placeholder = `obsidian-${view.vault.name}`;
        name.autocomplete = 'off';
        name.spellcheck = false;
        const start = pressFrom({
            id: `obsidian-send-${view.vault.name}-${place}`,
            title: 'Send to this branch',
            again: 'the vault sends its changes there',
            does: async () => send(name.value.trim())(),
        });
        row.append(name, start.element);
        s.appendChild(row);
        return s;
    };

    const panel = (place: string): HTMLDivElement => {
        const p = div('obsidian-panel');
        const state = byPlace.get(place);
        if (state) {
            p.append(div('obsidian-folder', state.folder));
            // "and if expanded, there should be a two stage button to allow me to unbind as well."
            const unbind = pressFrom({
                id: `obsidian-unbind-${view.vault.name}-${place}`,
                title: 'Unbind',
                again: 'the folder is unbound',
                does: async () => {
                    const response = await apiFetch('/api/vault/unbind', jsonBody('POST', { name: view.vault.name, place }));
                    if (!response.ok) throw new Error(await refusal(response));
                    await reload();
                },
            });
            // "and another button to simply disable it, but the bind is still there, it just doesnt do anything"
            // 「[Sonnet 5.5] One switch is the bind's state and the press: On where it does something, Off where it is kept and does nothing.」
            const disabled = state.state === 'disabled';
            const toggle = switchFrom({
                id: `obsidian-toggle-${view.vault.name}-${place}`,
                label: `${place} bind`,
                on: 'On',
                off: 'Off',
                value: !disabled,
                does: async (next) => {
                    const response = await apiFetch(`/api/vault/${next ? 'enable' : 'disable'}`, jsonBody('POST', { name: view.vault.name, place }));
                    if (!response.ok) throw new Error(await refusal(response));
                    await reload();
                },
            });
            const actions = div('obsidian-actions');
            actions.append(toggle.element, unbind.element);
            p.appendChild(actions);
            p.appendChild(sending(place, state));
            return p;
        }
        // 「[Opus 5.5] Inside a bound folder, nothing more is bound: its notes are that folder's.」
        const holding = [...byPlace.keys()].find(other => place.startsWith(other + '/'));
        if (holding) {
            p.append(div('obsidian-refused', `${holding} and ${place} are one place in the vault, or one holds the other`));
            return p;
        }
        // A folder holding bound notes takes no folder binding, only notes beside them: say so before anything is offered.
        const held = holds(place);
        if (held.length > 0) {
            p.append(div('obsidian-folder', `Holds bound notes: ${held.map(n => n.slice(place.length + 1)).join(', ')}. A note can be bound beside them; the folder itself cannot.`));
        }
        if (!binding) {
            p.append(pick(held.length > 0 ? 'Bind a note to a repository file' : 'Bind to repository', () => { binding = { at: '' }; draw(); }, 'obsidian-action'));
            return p;
        }
        const b = binding;
        const crumbs = div('obsidian-crumbs');
        crumbs.append(`${place} ⇄ `, b.owner ? pick(b.owner.login, () => { binding = { owner: b.owner, at: '' }; draw(); }, 'obsidian-crumb') : '…');
        if (b.repo) crumbs.append(' / ', pick(b.repo.slice(b.repo.lastIndexOf('/') + 1), () => { binding = { owner: b.owner, repo: b.repo, at: '' }; draw(); }, 'obsidian-crumb'));
        if (b.at) crumbs.append(` : ${b.at}`);
        p.appendChild(crumbs);

        const list = div('obsidian-list');
        p.appendChild(list);
        if (b.path !== undefined) {
            const at = b.file ? notePlaceOf(place, b.path) : place;
            p.append(div('obsidian-folder', `${b.repo}@${b.branch}:${b.path}=${at}`));
            // 「[Opus 5.5] The node's own refusal (server/vault.go): no place is another's or inside it.」
            const refused = clash(at) ?? (byPlace.has(at) ? `${at} is bound already` : null);
            if (refused) {
                p.append(div('obsidian-refused', refused));
                p.appendChild(pick('Cancel', () => { open = null; binding = null; draw(); }, 'obsidian-cancel'));
                return p;
            }
            const confirm = pressFrom({
                id: `obsidian-bind-${view.vault.name}-${at}`,
                title: 'Confirm',
                again: b.file ? 'the note is bound' : 'the folder is bound',
                does: async () => {
                    const response = await apiFetch('/api/vault/bind', jsonBody('POST', { name: view.vault.name, place: at, repo: b.repo, path: b.path }));
                    if (!response.ok) throw new Error(await refusal(response));
                    await reload();
                },
            });
            p.appendChild(confirm.element);
        } else {
            void fill(list, b, place);
        }
        p.appendChild(pick('Cancel', () => { open = null; binding = null; draw(); }, 'obsidian-cancel'));
        return p;
    };

    // Each step asks the node, as the App, for what can be clicked next.
    const fill = async (list: HTMLElement, b: Binding, place: string) => {
        // TODO(forge): The owners and repositories listed are the forge's own (see vault_bind.go); say which forge.
        list.appendChild(div('element-loading', 'Asking GitHub…'));
        try {
            if (!b.owner) {
                const { owners } = await apiJson<{ owners: Owner[] }>('/api/vault/owners');
                list.innerHTML = '';
                for (const owner of owners) {
                    const kind = owner.type === 'Organization' ? 'org' : 'user';
                    list.appendChild(pick(`${owner.login}  ${kind}`, () => { binding = { owner, at: '' }; draw(); }));
                }
            } else if (!b.repo) {
                const { repos } = await apiJson<{ repos: string[] }>(query('/api/vault/repos', { installation: String(b.owner.installation) }));
                list.innerHTML = '';
                for (const repo of repos) {
                    list.appendChild(pick(repo.slice(repo.lastIndexOf('/') + 1), () => { binding = { owner: b.owner, repo, at: '' }; draw(); }));
                }
            } else {
                const { dirs, files = [], branch } = await apiJson<{ dirs: string[]; files?: string[]; branch: string }>(query('/api/vault/subdirs', { repo: b.repo, path: b.at }));
                list.innerHTML = '';
                list.appendChild(div('obsidian-folder', `on ${branch}, its default branch`));
                // Where the vault's folder holds bound notes, a repository folder is only opened, never chosen.
                const foldersBindable = holds(place).length === 0;
                if (b.at && foldersBindable) list.appendChild(pick(`${b.at}  this folder`, () => { binding = { ...b, branch, path: b.at }; draw(); }, 'obsidian-pick obsidian-here'));
                for (const dir of dirs) {
                    const row = div('obsidian-subdir');
                    const into = () => { binding = { ...b, at: dir }; draw(); };
                    // ▸ opens it, as in the vault's own tree, and the name chooses it.
                    row.append(
                        pick('▸', into, 'obsidian-into'),
                        pick(dir.slice(dir.lastIndexOf('/') + 1), foldersBindable ? () => { binding = { ...b, branch, path: dir }; draw(); } : into),
                    );
                    list.appendChild(row);
                }
                // 「[Opus 5.5] A note or a story, at the repository's top as well: pressed, it is bound as a note.」
                for (const file of files) {
                    const row = div('obsidian-subdir obsidian-file');
                    const at = notePlaceOf(place, file);
                    const taken = byPlace.get(at);
                    if (taken) {
                        // Bound already: said as what it is bound to, not offered again.
                        row.append(div('obsidian-into'), div('obsidian-folder', `${file.slice(file.lastIndexOf('/') + 1)}  bound as ${at}`));
                    } else {
                        row.append(div('obsidian-into'), pick(file.slice(file.lastIndexOf('/') + 1), () => { binding = { ...b, branch, path: file, file: true }; draw(); }));
                    }
                    list.appendChild(row);
                }
                if (dirs.length === 0 && files.length === 0 && !b.at) list.appendChild(div('obsidian-folder', `${b.repo} has no folder or note on ${branch}.`));
            }
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            log.error(SEG.UI, `[ObsidianElement] binding ${place}: ${message}`, err);
            list.innerHTML = '';
            list.appendChild(div('obsidian-refused', message));
        }
    };

    draw();
}

/** Exported for tests: ask the node once and draw each vault from its answers. */
export async function load(container: HTMLElement): Promise<void> {
    const reload = () => load(container);
    try {
        const { vaults } = await apiJson<{ vaults: Vault[] }>('/api/vault');
        container.innerHTML = '';
        // "why cant it be conditional"
        // "its not like its not wanted"
        if (vaults.length === 0) {
            container.append(div('obsidian-not-set-up', NOT_SET_UP));
            return;
        }
        for (const vault of vaults) {
            const [{ dirs }, { folders }] = await Promise.all([
                apiJson<{ dirs: string[] }>(query('/api/vault/dirs', { name: vault.name })),
                apiJson<{ folders: FolderState[] }>(query('/api/vault/states', { name: vault.name })),
            ]);
            const section = div('obsidian-vault-section');
            container.appendChild(section);
            renderVault(section, { vault, dirs, states: folders }, reload);
        }
    } catch (err: unknown) {
        const message = `the node did not say its vaults: ${err instanceof Error ? err.message : String(err)}`;
        log.error(SEG.UI, `[ObsidianElement] ${message}`, err);
        container.innerHTML = '';
        container.appendChild(div('element-error', message));
    }
}

// Who this is for: whoever reaches these (audience.ts).
export const needs = ['/api/vault'] as const;

export function createObsidianElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Obsidian',
        symbol: '◆',
        renderContent: () => {
            const content = div('obsidian-element-content');
            const vaults = div('obsidian-vaults');
            vaults.appendChild(div('element-loading', 'Loading the node’s vaults…'));
            content.append(vaults);
            void load(vaults);
            return content;
        },
    };
}

/** Opens the Obsidian element. */
export function openObsidianElement(): void {
    openElement(ELEMENT_ID);
}
