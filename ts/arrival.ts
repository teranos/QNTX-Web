/**
 * The arrival: what a person chose to be called, asked once and never required.
 */

// Proving a listed route is what created the User, so this page is a courtesy
// rather than a gate. Skipping it leaves a ROOT User called root, which is what
// they were already called (ADR-031).

import { apiFetch } from './client';
import { field, pressable, skippable, say } from './door';

export interface Profile {
    display_name?: string;
    name: string;
    email_addresses?: string[];
    phone_numbers?: string[];
}

/** What this node calls the signed-in User. */
export async function profile(): Promise<Profile> {
    const response = await apiFetch('/auth/user/arrival');
    if (!response.ok) {
        throw new Error(`this node did not say what it calls you (${response.status} ${response.statusText})`);
    }
    return await response.json() as Profile;
}

/** Sends what was typed. Empty fields are a person saying nothing, not an error. */
async function record(displayName: string, email: string, phone: string): Promise<Profile> {
    const response = await apiFetch('/auth/user/arrive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: displayName, email, phone }),
    });
    if (!response.ok) {
        const detail = await response.json().catch((err: unknown) => ({ error: `${response.statusText} (unreadable body: ${err})` }));
        throw new Error(detail.error ?? `this node would not record it (${response.status})`);
    }
    return await response.json() as Profile;
}

/** Draws the page and resolves once it is answered or skipped. Null is skipped. */
export function renderArrival(host: HTMLElement): Promise<Profile | null> {
    return new Promise((resolve) => {
        const name = field('display-name', 'display name', 'text');
        const email = field('email', 'email', 'email');
        const phone = field('phone', 'phone', 'tel');
        const go = pressable('Continue', () => { void submit(); });
        const later = skippable('skip — you are root either way', () => { resolve(null); });

        // 「[Opus 5.6] The question stands on the field it asks for, and what went wrong takes its place. The door's own」
        // 「[Opus 5.6] line keeps to one spot of the window, and lay over the buttons.」
        const asked = document.createElement('div');
        asked.className = 'door-asks';
        asked.textContent = 'what should this node call you?';
        say('');

        host.append(asked, name.el, email.el, phone.el, go, later);
        name.input.focus();

        async function submit() {
            const typedName = name.input.value.trim();
            const typedEmail = email.input.value.trim();
            const typedPhone = phone.input.value.trim();
            if (!typedName && !typedEmail && !typedPhone) {
                resolve(null);
                return;
            }

            try {
                resolve(await record(typedName, typedEmail, typedPhone));
            } catch (e) {
                asked.textContent = e instanceof Error ? e.message : String(e);
                asked.classList.add('door-bad');
            }
        }

        for (const input of [name.input, email.input, phone.input]) {
            input.addEventListener('keydown', event => {
                if ((event as KeyboardEvent).key === 'Enter') {
                    event.preventDefault();
                    void submit();
                }
            });
        }
    });
}
