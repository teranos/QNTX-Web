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

describe('consecutive tool lines', () => {
    const read = (turns: Array<{ speaker: string; text: string }>): SessionRead => ({
        session: 's', subjects: [], started: '', ended: new Date().toISOString(), folded: 0, model: '', effort: '',
        turns: turns.map((t) => ({ at: new Date().toISOString(), of: '', ...t })),
    });
    const did = (body: HTMLElement) => Array.from(body.querySelectorAll('.chat-did')).map((row) => row.textContent);

    // "Still it feels like you could put three times as much information in there": what a tool did, one after another,
    // 「[Opus 5.5] is one line, each still whole.」
    test('one after another are one line, each whole', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'tool', text: 'ToolSearch' }, { speaker: 'mcp', text: 'mcp__qntx__github_ask' }]));
        expect(did(body)).toEqual(['used ToolSearch · asked qntx: github_ask']);
    });

    test('a command keeps a line of its own', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'tool', text: 'git push' }, { speaker: 'tool', text: 'ToolSearch' }, { speaker: 'read', text: 'a.ts' }]));
        expect(did(body)).toEqual(['$ git push', 'used ToolSearch · read a.ts']);
    });

    test('something said between them keeps them apart', () => {
        const body = document.createElement('div');
        renderChat(body, read([{ speaker: 'tool', text: 'ToolSearch' }, { speaker: 'assistant', text: 'found it' }, { speaker: 'read', text: 'a.ts' }]));
        expect(did(body)).toEqual(['used ToolSearch', 'read a.ts']);
    });

    test('a live row joins the line before it the same way', () => {
        const live = document.createElement('div');
        appendRow(live, chatRow('did', Object.assign(document.createElement('pre'), { className: 'chat-tool', textContent: 'used ToolSearch' })));
        appendRow(live, chatRow('did', Object.assign(document.createElement('pre'), { className: 'chat-tool', textContent: 'read a.ts' })));
        expect(did(live)).toEqual(['used ToolSearch · read a.ts']);
    });
});
