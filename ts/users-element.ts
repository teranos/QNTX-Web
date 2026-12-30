/**
 * Users Element — ROOT over every User (ADR-031).
 */

// "could you create a ts Users glyph to let us do the minimal management of users as ROOT ?"

// Plain window, reached from the Self element. Lists every User as the record
// holds them; pressing a name opens that User, where the switch on them is.

import type { Element } from '@teranos/elements';
import { createTable, tableCell, type TableRow, pressFrom } from '@teranos/elements';
import { openElement } from './sidebar.ts';
import { apiJson } from './client/http';
import { log, SEG } from './logger';
import { person } from './self-person';
import { stacked } from './table-cell';
import { openUserElement } from './user-element';
import { openInvitationCancel, openUserInviteElement, type InvitationRecord } from './user-invite-element';
import { errorBox } from './element-parts';

/** One User, as the record holds them. Nothing here is a secret: a key is a
 *  DID and an account is what a provider calls it. */
export interface UserRecord {
    id: string;
    display_name?: string;
    email_addresses?: string[];
    phone_numbers?: string[];
    level: string;
    namespace?: string;
    created_by?: string;
    disabled_by?: string;
    keys?: { did: string; origin: string }[];
    accounts?: { provider: string; canonical_id: string; handle?: string }[];
    created_at: number;
}

export const ELEMENT_ID = 'users-element';

/** What the ROOT User is called before they say otherwise (ADR-031). */
const ROOT_NAME = 'root';

/** A User who has said nothing, and is not ROOT. */
const UNNAMED = '—';

async function fetchUsers(): Promise<UserRecord[]> {
    return await apiJson<UserRecord[]>('/auth/users');
}

/** What to call a User: their name, root for the ROOT User, and a dash for
 *  a person who has not said. */
export function nameOf(u: UserRecord): string {
    if (u.display_name) return u.display_name;
    if (u.level === 'ROOT') return ROOT_NAME;
    return UNNAMED;
}

/** A User's created_at is milliseconds, the way the node writes it. */
export function fmt(ms: number): string {
    if (!ms) return '—';
    return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/** On or off, and who switched it. */
function statusPill(u: UserRecord): HTMLTableCellElement {
    const td = document.createElement('td');
    const pill = document.createElement('span');

    if (u.disabled_by) {
        pill.textContent = 'off';
        pill.className = 'element-pill element-pill-off';
        td.appendChild(pill);
        const by = document.createElement('span');
        by.className = 'element-pill-when';
        by.textContent = `by ${u.disabled_by}`;
        td.appendChild(by);
        return td;
    }
    pill.textContent = 'on';
    pill.className = 'element-pill element-pill-on';
    td.appendChild(pill);
    return td;
}

const HEADS = ['Name', 'Level', 'Created', 'Status'] as const;

/** Exported for tests: every User, a row each. A row is a way in to the
 *  User and nothing else. */
export function renderList(container: HTMLElement, users: UserRecord[], invitations: InvitationRecord[] = []): void {
    container.innerHTML = '';

    if (users.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'element-loading';
        empty.textContent = 'No Users. This node belongs to nobody yet.';
        container.appendChild(empty);
        return;
    }

    // "TABLES BEING MAX 4 col": the name carries the User's mail, and the
    // level the door they came in by.
    const rows: TableRow<typeof HEADS>[] = [];
    // "but why dont i see my outgoing invitations in the same list, and a way for me to open the would-be-user"
    for (const inv of invitations) {
        if (inv.state !== 'open') continue;
        rows.push(invitationRow(inv));
    }
    for (const u of users) {
        const name = stacked(nameOf(u), u.email_addresses?.length ? u.email_addresses.join(', ') : '—');
        // The id is the one thing about a User that never changes, and it is
        // on the row rather than in a hover.
        name.title = u.id;
        // Pressing a name opens that User whole.
        name.style.cursor = 'pointer';
        name.addEventListener('click', () => { openUserElement(u); });
        rows.push({
            cells: [name, stacked(u.level, u.namespace || '—'), tableCell(fmt(u.created_at), 'element-time'), statusPill(u)],
        });
    }
    const table = createTable('users', HEADS, rows);
    container.appendChild(table);
}

/** An open invitation, as the would-be User it is. Pressing the name opens
 *  it, with its cancel. */
function invitationRow(inv: InvitationRecord): TableRow<typeof HEADS> {
    const name = stacked(inv.display_name || UNNAMED, inv.email);
    name.title = inv.id;
    name.style.cursor = 'pointer';
    name.addEventListener('click', () => { openInvitationCancel(inv.id); });
    const status = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'element-pill element-pill-invited';
    pill.textContent = 'invited';
    status.appendChild(pill);
    return { cells: [name, stacked('invited', inv.namespace), tableCell(fmt(inv.created_at), 'element-time'), status] };
}

/** The invitations ROOT sent. A node that will not list them still lists its
 *  Users. */
async function fetchInvitations(): Promise<InvitationRecord[]> {
    try {
        return await apiJson<InvitationRecord[]>('/auth/invitations');
    } catch (err: unknown) {
        log.error(SEG.UI, '[UsersElement] the node did not list its invitations', err);
        return [];
    }
}

async function refreshList(container: HTMLElement): Promise<void> {
    const [users, invitations] = await Promise.all([fetchUsers(), fetchInvitations()]);
    renderList(container, users, invitations);
}

// "as root, i press the + and i can create a new user, like how i would create a new oauth token"

/** Exported for tests: the way to the invite element, the + Access Tokens has. */
export function renderInviteLink(container: HTMLElement, invited?: () => void): void {
    container.innerHTML = '';
    container.style.padding = '8px 0';

    const invite = pressFrom({ id: 'users-invite', title: '+', does: async () => {
        openUserInviteElement(invited);
    } });
    invite.element.title = 'invite a user';
    invite.element.setAttribute('aria-label', 'Invite a user');
    container.appendChild(invite.element);

    // Inviting is a session's act, the way switching a person is.
    person().then(who => {
        if (who.via !== 'token') return;
        const why = 'only a session invites a user, and this page reaches the node as a token';
        invite.hold(why);
        container.title = why;
    }).catch((err: unknown) => {
        log.error(SEG.UI, '[UsersElement] the node did not say who is looking', err);
    });
}

// Who this is for: whoever reaches these (audience.ts).
export const needs = ['/auth/users', '/auth/invitations'] as const;

export function createUsersElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Users',
        symbol: '⚇',
        // 「[Fable 5.1] A window on a desktop, the screen on a phone, as a room is.」
        // "and Users on Desktop doesnt need to go full screen"
        opensAs: window.matchMedia?.('(max-width: 768px)').matches ? 'panel' : 'window',
        renderContent: () => {
            const content = document.createElement('div');
            content.className = 'users-element-content';
            content.style.display = 'flex';
            content.style.flexDirection = 'column';
            content.style.gap = '8px';
            content.style.padding = '12px';
            // 「[Fable 5.1] A window's width, not the screen's. The package makes a panel of what measures wider than 80% of the」
            // 「[Fable 5.1] viewport (fitsAsWindow), and the table's preferred width is 1160px; its max-width is the package's to set」
            // 「[Fable 5.1] (fit.ts), so the content says its width, and the table takes 100% of that.」
            // "and Users on Desktop doesnt need to go full screen"
            content.style.width = '640px';
            // 「[Sonnet 5.5] Border-box: the package caps every box at max-width: 100% (fit.ts), and a content-box one adds its 12px」
            // 「[Sonnet 5.5] padding on top of that cap, 24px wider than what holds it: on a phone, TOO WIDE and the element dead.」
            content.style.boxSizing = 'border-box';

            const listContainer = document.createElement('div');
            listContainer.className = 'users-list';
            listContainer.innerHTML = '<div class="element-loading">Loading Users…</div>';

            const inviteContainer = document.createElement('div');
            inviteContainer.className = 'users-invite-link';
            renderInviteLink(inviteContainer, () => { void refreshList(listContainer); });

            content.appendChild(inviteContainer);
            content.appendChild(listContainer);

            refreshList(listContainer).catch((err: unknown) => {
                log.error(SEG.UI, '[UsersElement] the node did not list its Users', err);
                listContainer.innerHTML = '';
                listContainer.appendChild(errorBox(`the node did not list its Users: ${err instanceof Error ? err.message : String(err)}`));
            });

            return content;
        },
    };
}

/** Opens the Users element. Called from the Self element. */
export function openUsersElement(): void {
    openElement(ELEMENT_ID);
}
