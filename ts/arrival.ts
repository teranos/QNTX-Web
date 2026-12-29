/**
 * The arrival: what a person chose to be called, asked once and never required.
 * 「[Fable 5.2] One question a page.」
 */

// Proving a listed route is what created the User, so this page is a courtesy
// rather than a gate. Skipping it leaves a ROOT User called root, which is what
// they were already called (ADR-031).

import { apiFetch } from './client';
import { field, pressable, say } from './door';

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

/** Sends what was typed on one page. */
async function record(typed: { display_name: string } | { email: string }): Promise<Profile> {
    const response = await apiFetch('/auth/user/arrive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(typed),
    });
    if (!response.ok) {
        const detail = await response.json().catch((err: unknown) => ({ error: `${response.statusText} (unreadable body: ${err})` }));
        throw new Error(detail.error ?? `this node would not record it (${response.status})`);
    }
    return await response.json() as Profile;
}

// "you get asked for name"
// "you enter it or dont"
// "there is 1 button, 1 action per screen"
// "next one is mail"
// "and thats it"

/** Draws the pages, one question each, and resolves after the last. Null is nothing said. */
export function renderArrival(host: HTMLElement): Promise<Profile | null> {
    return new Promise((resolve) => {
        let said: Profile | null = null;

        /** One page: one field, one button. Empty is a person saying nothing, not an error.
         *  「[Fable 5.2] The field says what it asks for; a question is the door's line, where there is one.」 */
        function ask(question: string, label: string, type: string, send: (typed: string) => Promise<Profile>, next: () => void) {
            const answer = field(label, type);
            const go = pressable('Continue', () => { void answered(); });
            let sending = false;

            host.replaceChildren(answer.el, go);
            say(question);
            answer.input.focus();

            async function answered() {
                if (sending) return;
                const typed = answer.input.value.trim();
                if (typed) {
                    sending = true;
                    try {
                        said = await send(typed);
                    } catch (e) {
                        // 「[Fable 5.2] What this page asked for was refused: it is said here, on this page.」
                        say(e instanceof Error ? e.message : String(e), true);
                        return;
                    } finally {
                        sending = false;
                    }
                }
                next();
            }

            answer.input.addEventListener('keydown', event => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    void answered();
                }
            });
        }

        ask('what should this node call you?', 'display name', 'text', (name) => record({ display_name: name }), () => {
            ask('', 'email', 'email', (email) => record({ email }), () => resolve(said));
        });
    });
}
