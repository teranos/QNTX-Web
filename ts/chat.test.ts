// 「[Opus 5.5] What an agent said, as the chat draws it.」

import { describe, test, expect } from 'bun:test';
import { appendRow, chatRow, renderAssistant, renderChat, type SessionRead } from './chat';

describe('renderAssistant', () => {
    // "Still it feels like you could put three times as much information in there": a blank line between paragraphs was
    // 「[Opus 5.5] a whole empty line of the chat. It is a paragraph's gap, which the stylesheet sizes.」
    test('a blank line between paragraphs is a gap, not an empty line', () => {
        expect(renderAssistant('one\n\ntwo')).toBe('one\n<span class="chat-para"></span>two\n');
    });

    test('a blank line inside a code block stays a line of the code', () => {
        expect(renderAssistant('```\na\n\nb\n```')).toBe('<pre class="chat-code"><code>a\n\nb\n</code></pre>');
    });
});

// "Why make the terminal output take precedence over the prose output? No chat does it, most hide it between
// something else tht you can expand"
describe('Jenny: what tools did folds into one line, opened to all of it', () => {
    const read = (turns: Array<{ speaker: string; text: string }>): SessionRead => ({
        session: 's', subjects: [], started: '', ended: new Date().toISOString(), folded: 0, model: '', effort: '',
        turns: turns.map((t) => ({ at: new Date().toISOString(), of: '', ...t })),
    });
    const folds = (body: HTMLElement) => Array.from(body.querySelectorAll('.chat-fold > summary')).map((s) => s.textContent);
    const tool = (text: string) => chatRow('did', Object.assign(document.createElement('pre'), { className: 'chat-tool', textContent: text }));
    const got = (text: string) => chatRow('got', Object.assign(document.createElement('pre'), { className: 'chat-text', textContent: text }));

    test('one after another, they are one line that says each, whole', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'tool', text: 'ToolSearch' }, { speaker: 'mcp', text: 'mcp__qntx__github_ask' }]));
        expect(folds(body)).toEqual(['used ToolSearch · asked qntx: github_ask']);
    });

    test('a command is said as run, and commands in a row are counted', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'tool', text: 'git push' }, { speaker: 'tool', text: 'git status' }, { speaker: 'read', text: 'a.ts' }]));
        expect(folds(body)).toEqual(['ran 2 commands · read a.ts']);
    });

    test('opened, each is there whole: the command, and what it gave back', () => {
        const live = document.createElement('div');
        appendRow(live, tool('$ echo \'{"jsonrpc":"2.0"}\' | herdr-core connect'));
        appendRow(live, got('qntx-1d2daba4 live done'));
        const fold = live.querySelector('.chat-fold') as HTMLDetailsElement;
        expect(live.children.length).toBe(1);
        expect(fold.open).toBe(false);
        expect(fold.querySelector('summary')!.textContent).toBe('ran a command');
        expect(Array.from(fold.querySelectorAll('.chat-row')).map((r) => r.textContent)).toEqual([
            '$ echo \'{"jsonrpc":"2.0"}\' | herdr-core connect', 'qntx-1d2daba4 live done']);
    });

    // "governance needs to be observable"
    test('what governs the agent is one line, opened to all of it', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'human', text: 'hello' }, { speaker: 'governed', text: 'Told by the node:\nYou are the garden.\n\nnode-rules.pbt:\nscope {}' }]));
        expect(folds(body)).toEqual(['what governs it']);
        const fold = body.querySelector('.chat-fold') as HTMLDetailsElement;
        expect(fold.open).toBe(false);
        expect(fold.textContent).toContain('Told by the node:\nYou are the garden.\n\nnode-rules.pbt:\nscope {}');
    });

    test('something said between them keeps them apart', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'tool', text: 'ToolSearch' }, { speaker: 'assistant', text: 'found it' }, { speaker: 'read', text: 'a.ts' }]));
        expect(folds(body)).toEqual(['used ToolSearch', 'read a.ts']);
    });

    test('a live row joins the fold before it', () => {
        const live = document.createElement('div');
        appendRow(live, tool('used ToolSearch'));
        appendRow(live, tool('read a.ts'));
        expect(folds(live)).toEqual(['used ToolSearch · read a.ts']);
    });
});

// "Why are they different in the first place, it's frustrating beyond belief": what you and an agent say is at one
// 「[Opus 5.5] size in a chat and in a room.」
describe('Tim: prose is at the room\'s size', () => {
    test('what you said and what an agent said are sized md, what a tool did is not', () => {
        const body = document.createElement('div');
        renderChat(body, {
            session: 's', subjects: [], started: '', ended: new Date().toISOString(), folded: 0, model: '', effort: '',
            turns: [
                { at: new Date().toISOString(), of: '', speaker: 'person', text: 'Go' },
                { at: new Date().toISOString(), of: '', speaker: 'agent', text: 'GO noted.' },
                { at: new Date().toISOString(), of: '', speaker: 'tool', text: 'git push' },
            ],
        });
        expect(body.querySelector('.chat-you')!.getAttribute('data-text-size')).toBe('md');
        expect(body.querySelector('.chat-said')!.getAttribute('data-text-size')).toBe('md');
        expect(body.querySelector('.chat-did')!.hasAttribute('data-text-size')).toBe(false);
    });
});
