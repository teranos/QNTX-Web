import { describe, expect, test } from 'bun:test';
import { Lines } from './lines';
import { Files } from './agents';

const get = (path: string) => new Request(`http://mock.test${path}`);

describe('the mock holds pictures, and lines', () => {
    test('Tim: what it holds is listed newest first, by the name of its bytes, and answers to it', () => {
        const files = new Files();
        files.keep(new TextEncoder().encode('a'), 'image/webp', 'harbour.webp');
        const kite = files.keep(new TextEncoder().encode('b'), 'image/webp', 'kite.webp');
        expect(files.listed(50).map(one => one.filename)).toEqual(['kite.webp', 'harbour.webp']);
        expect(files.listed(1)).toHaveLength(1);
        expect(kite.asset).toMatch(/^sha256:[0-9a-f]{64}$/);
        expect(files.get(kite.asset)!.bytes).toEqual(files.get(kite.id)!.bytes);
    });

    test('Jenny: a line written is read back first, by its predicate and context, and the ones it had stay', async () => {
        const lines = new Lines([{ id: 'AT-1', subjects: ['sum'], predicates: ['handler'], contexts: ['default'] }]);
        for (const predicate of ['deleted', 'restored']) {
            const written = await lines.answer(new Request('http://mock.test/api/attestations', { method: 'POST', body: JSON.stringify({ subjects: ['kite'], predicates: [predicate], contexts: ['pictures'] }) }));
            expect(written!.status).toBe(201);
        }
        const read = async (path: string) => (await (await lines.answer(get(path)))!.json() as { predicates: string[] }[]).map(one => one.predicates[0]);
        expect(await read('/api/attestations?predicate=deleted,restored&context=pictures')).toEqual(['restored', 'deleted']);
        expect(await read('/api/attestations')).toEqual(['restored', 'deleted', 'handler']);
        expect(await lines.answer(get('/api/other'))).toBeNull();
    });
});
