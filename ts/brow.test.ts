/**
 * The brow — the node's status line around the Dynamic Island.
 *
 * Personas:
 * - Tim: happy path — geometry from the inset, items painted well/unwell
 * - Spike: edge cases — no headroom, no shell, forced preview, empty row
 * 「[Opus 5.5] - Jenny: complex scenarios — an ear holds what fits, whole」
 */

import { describe, test, expect, beforeEach } from 'bun:test';
import { browGeometry, fillBrow, shouldMountBrow, buildBrow, paintBrow, type StatusItem } from './brow';

beforeEach(() => {
    document.body.innerHTML = '';
});

describe('Tim: geometry falls out of the safe-area inset', () => {
    // The island families share one relation: the safe line sits 11pt below
    // a 37pt island. 59pt of inset → the island's top is at 11.
    test('a 59px inset puts the band level with the island', () => {
        const g = browGeometry(59, 393);
        expect(g.bandTop).toBe(11);
        expect(g.bandHeight).toBe(37);
        expect(g.sliverHeight).toBe(11);
    });

    test('a 62px inset (the larger family) puts the band at 14', () => {
        const g = browGeometry(62, 402);
        expect(g.bandTop).toBe(14);
    });

    test('the ears end at the island column, margin included', () => {
        const g = browGeometry(59, 393);
        expect(g.gapLeft).toBe(Math.floor(393 / 2 - 63 - 8));
        expect(g.gapRight).toBe(Math.ceil(393 / 2 + 63 + 8));
        expect(g.gapRight - g.gapLeft).toBeGreaterThanOrEqual(126 + 16);
    });
});

describe('Tim: the row is painted from the node’s items', () => {
    const items: StatusItem[] = [
        { name: 'QNTX', symbol: '+' },
        { name: 'pulse', note: '0.4.2', symbol: '+' },
        { name: 'pty', symbol: '!' },
    ];

    test('every item is painted, the first in the left ear', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);
        paintBrow(brow, items);

        expect(brow.leftEar.textContent).toStartWith('+QNTX');
        expect(brow.root.textContent).toContain('pulse');
        expect(brow.root.textContent).toContain('pty');
    });

    test('well and unwell wear their classes; notes ride along dimmed', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);
        paintBrow(brow, items);

        expect(brow.leftEar.querySelector('.brow-well')).not.toBeNull();
        expect(brow.root.querySelector('.brow-unwell')!.textContent).toContain('pty');
        expect(brow.root.querySelector('.brow-note')!.textContent).toBe('0.4.2');
    });

    test('anything unwell turns the sliver solid', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);

        paintBrow(brow, [{ name: 'QNTX', symbol: '+' }]);
        expect(brow.sliver.classList.contains('brow-sliver-unwell')).toBe(false);

        paintBrow(brow, items);
        expect(brow.sliver.classList.contains('brow-sliver-unwell')).toBe(true);
    });

    test('repainting replaces, never accumulates', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);
        paintBrow(brow, items);
        paintBrow(brow, items);
        expect(brow.root.querySelectorAll('.brow-item').length).toBe(3);
    });
});

describe('Spike: the brow only exists where it belongs', () => {
    test('no headroom, no brow', () => {
        expect(shouldMountBrow(0, true)).toBe(false);
    });

    test('a notch-sized inset outside the shell is not a brow', () => {
        expect(shouldMountBrow(59, false)).toBe(false);
    });

    test('shell plus island headroom mounts', () => {
        expect(shouldMountBrow(59, true)).toBe(true);
    });

    test('?brow forces a preview anywhere', () => {
        expect(shouldMountBrow(0, false, true)).toBe(true);
    });

    test('an empty row paints an empty, well brow', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);
        paintBrow(brow, []);
        expect(brow.leftEar.querySelectorAll('.brow-item').length).toBe(0);
        expect(brow.sliver.classList.contains('brow-sliver-unwell')).toBe(false);
    });
});

// "Nothing about the fact that you have room to put more in there?"
// "Three times as much because they can be three lines ?"
describe('Jenny: the ears are read in order, as many lines as they hold', () => {
    const items = (...names: string[]) => names.map((name) => ({ symbol: '+', name }));
    const kept = (ear: HTMLElement) => Array.from(ear.querySelectorAll('.brow-item')).map((c) => c.textContent);
    // 「[Opus 5.5] An ear holds this many characters, whatever lines they fall on.」
    const holding = (left: number, right: number) => {
        const brow = buildBrow(59, 393);
        const fits = (ear: HTMLElement) => (ear.textContent ?? '').length <= (ear === brow.leftEar ? left : right);
        return { brow, fits };
    };

    test('the left ear fills first, then the right', () => {
        const { brow, fits } = holding(10, 10);
        fillBrow(brow, items('aaa', 'bbb', 'ccc', 'ddd'), fits);
        expect(kept(brow.leftEar)).toEqual(['+aaa', '+bbb']);
        expect(kept(brow.rightEar)).toEqual(['+ccc', '+ddd']);
    });

    test('an item that does not fit in what is left of the left ear goes to the right, and the left takes nothing after it', () => {
        const { brow, fits } = holding(12, 30);
        fillBrow(brow, items('QNTX', 'attestations', 'a'), fits);
        expect(kept(brow.leftEar)).toEqual(['+QNTX']);
        expect(kept(brow.rightEar)).toEqual(['+attestations', '+a']);
    });

    test('an item that fits in neither ear is dropped whole, and the next is still drawn', () => {
        const { brow, fits } = holding(6, 12);
        fillBrow(brow, items('QNTX', 'labels-never-break', 'rooms'), fits);
        expect(kept(brow.leftEar)).toEqual(['+QNTX']);
        expect(kept(brow.rightEar)).toEqual(['+rooms']);
    });

    test('a name and its note are one item: dropped together', () => {
        const { brow, fits } = holding(6, 12);
        fillBrow(brow, [{ symbol: '+', name: 'QNTX' }, { symbol: '+', name: 'datapunt', note: '0.3.12-f95f8b2dd930fbfd' }], fits);
        expect(brow.root.textContent).not.toContain('datapunt');
        expect(brow.root.textContent).not.toContain('0.3.12');
    });

    test('ears that hold nothing hold nothing', () => {
        const { brow, fits } = holding(0, 0);
        fillBrow(brow, items('a'), fits);
        expect(brow.root.querySelectorAll('.brow-item').length).toBe(0);
    });
});
