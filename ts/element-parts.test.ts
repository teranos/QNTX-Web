// 「[Sonnet 5.5] The small parts the standing elements are built from. A table cell is not」
// 「[Sonnet 5.5] one of them: @teranos/elements draws that (tableCell), and one copy is enough.」

import { describe, test, expect } from 'bun:test';
import * as parts from './element-parts';

describe('Tim: the parts a standing element is built from', () => {
    test('are the ones @teranos/elements has no word for', () => {
        expect(Object.keys(parts).sort()).toEqual(['errorBox', 'labelled', 'row', 'said', 'section', 'styled']);
    });
});
