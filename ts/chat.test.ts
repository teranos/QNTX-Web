// 「[Opus 5.5] What an agent said, as the chat draws it.」

import { describe, test, expect } from 'bun:test';
import { renderAssistant } from './chat';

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
