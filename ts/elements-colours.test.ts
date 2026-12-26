// "it should be like provided by the host. What those colors are"
// 「[Opus 5.6] QNTX is that host: every colour elements asks for by name is given in tokens.css, or it is drawn grey.」

import { describe, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';

const root = join(import.meta.dir, '..');
const elements = dirname(Bun.resolveSync('@teranos/elements/package.json', root));

const asked = new Set<string>();
for (const file of new Glob('**/*.js').scanSync(elements)) {
    if (/node_modules|test|examples|browser\//.test(file)) continue;
    for (const [, name] of readFileSync(join(elements, file), 'utf8').matchAll(/var\((--elements-[a-z0-9-]+)\s*[,)]/g)) asked.add(name!);
}
const given = new Set([...readFileSync(join(root, 'css/tokens.css'), 'utf8').matchAll(/^\s*(--elements-[a-z0-9-]+):/gm)].map(([, name]) => name!));

describe('Tim: the colours elements asks its host for', () => {
    test('are asked for by name', () => expect(asked.size).toBeGreaterThan(20));
    test('are all given', () => expect([...asked].filter((name) => !given.has(name)).sort()).toEqual([]));
});

describe('Spike: a colour nobody asks for', () => {
    test('is not given', () => expect([...given].filter((name) => !asked.has(name)).sort()).toEqual([]));
});
