// "Why can't the divider be a divider?"
// "QNTX is making checkboxes by hand and we are creating a checkbox in Elements."
// 「[Opus 5.6] A line between two things is elements' divider, not a border drawn by hand.」

import { describe, expect, test } from 'bun:test';
import { renderItem } from './components/element/attestation-attrs.ts';
import { renderResultContent } from './components/element/result-element.ts';
import { renderSparklines, windowOf } from './components/sparkline.ts';
import { showToast } from './toast.ts';

const lines = (el: Element) => [...el.querySelectorAll<HTMLElement>('hr[data-divider]')];

describe('Tim: a divider between two things', () => {
    test('a heading and the sparklines under it', () => {
        const at = document.createElement('div');
        renderSparklines(at, 'Events', [], windowOf([]));
        expect(lines(at)).toHaveLength(1);
        expect(at.firstElementChild!.textContent).toBe('Events');
    });

    test('what was asked of a prompt, and what it answered', () => {
        const at = renderResultContent(null, [], undefined, 'count the boats');
        expect([...at.children].map((el) => el.tagName)).toEqual(['DIV', 'HR', 'DIV']);
    });
});

describe('Spike: nothing to divide', () => {
    test('a result with no prompt has no divider', () => {
        expect(lines(renderResultContent(null, []))).toEqual([]);
    });

    test('one item has no divider, two have one', () => {
        const items = (n: number) => renderItem(Array.from({ length: n }, (_, i) => ({ name: `boat ${i}` })));
        expect(lines(items(1))).toHaveLength(0);
        expect(lines(items(2))).toHaveLength(1);
    });
});

describe('Jenny: a toast with details', () => {
    test('its divider is hidden and shown with them, and does not scroll', () => {
        showToast('refused', { details: ['the harbour is closed'] });
        const line = lines(document.body).at(-1)!;
        const fold = line.parentElement!;
        expect(fold.style.display).toBe('none');
        expect(line.nextElementSibling!.className).toBe('toast-details');
        [...document.querySelectorAll<HTMLElement>('.toast-details-toggle')].at(-1)!.click();
        expect(fold.style.display).toBe('block');
        document.getElementById('toast-container')?.remove();
    });
});
