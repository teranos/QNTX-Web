/**
 * The brow — the node's status line around the Dynamic Island.
 *
 * Personas:
 * - Tim: happy path — geometry from the inset, items painted well/unwell
 * - Spike: edge cases — no headroom, no shell, forced preview, empty row
 * 「[Opus 5.5] - Jenny: complex scenarios — an ear holds what fits, whole」
 */

import { describe, test, expect, beforeEach } from 'bun:test';
import { browGeometry, fillEar, shouldMountBrow, buildBrow, paintBrow, type StatusItem } from './brow';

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

    test('first item takes the left ear, the rest the right', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);
        paintBrow(brow, items);

        expect(brow.leftEar.textContent).toContain('QNTX');
        expect(brow.rightEar.textContent).toContain('pulse');
        expect(brow.rightEar.textContent).toContain('pty');
        expect(brow.leftEar.textContent).not.toContain('pty');
    });

    test('well and unwell wear their classes; notes ride along dimmed', () => {
        const brow = buildBrow(59, 393);
        document.body.appendChild(brow.root);
        paintBrow(brow, items);

        expect(brow.leftEar.querySelector('.brow-well')).not.toBeNull();
        expect(brow.rightEar.querySelector('.brow-unwell')!.textContent).toContain('pty');
        expect(brow.rightEar.querySelector('.brow-note')!.textContent).toBe('0.4.2');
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
        expect(brow.rightEar.querySelectorAll('.brow-item').length).toBe(2);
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

// "One line, always: an item that does not fit is dropped whole, never clipped." The right ear is laid out from its
// 「[Opus 5.5] end: what runs past it runs off its start, where a scroll width does not count it, so "labels-never-break" was」
// 「[Opus 5.5] drawn as "-break". What fits is measured from the items themselves.」
describe('Jenny: an ear holds what fits, whole', () => {
    const items = (...names: string[]) => names.map((name) => ({ symbol: '+', name }));
    const sized = (width: number, room: number) => ({ room: () => room, width: () => width, gap: () => 8 });

    test('items wider than the ear: the trailing ones are dropped whole until the rest fit', () => {
        const ear = document.createElement('div');
        fillEar(ear, items('a', 'b', 'c'), sized(60, 140));
        expect(Array.from(ear.children).map((c) => c.textContent)).toEqual(['+a', '+b']);
    });

    test('items that fit are all kept', () => {
        const ear = document.createElement('div');
        fillEar(ear, items('a', 'b'), sized(60, 128));
        expect(ear.children.length).toBe(2);
    });

    test('an item too wide for what is left is dropped whole, and one after it that fits is still drawn', () => {
        const ear = document.createElement('div');
        const widths: Record<string, number> = { '+labels-never-break': 150, '+rooms': 90 };
        fillEar(ear, items('labels-never-break', 'rooms'), { room: () => 115, width: (item) => widths[item.textContent ?? ''] ?? 0, gap: () => 8 });
        expect(Array.from(ear.children).map((c) => c.textContent)).toEqual(['+rooms']);
    });

    test('one item wider than the ear is dropped, not clipped', () => {
        const ear = document.createElement('div');
        fillEar(ear, items('labels-never-break'), sized(200, 120));
        expect(ear.children.length).toBe(0);
    });
});
