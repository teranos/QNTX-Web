/**
 * @jest-environment jsdom
 *
 * 「[Opus 5.6] Who said it, and not who passed it on.」
 */

import { describe, test, expect } from 'bun:test';
import { metaFrom } from './attestation-meta.ts';
import type { Attestation } from '../../generated/proto/plugin/grpc/protocol/atsstore';

const written = (over: Partial<Attestation>): Attestation => ({
    id: 'AS-1',
    subjects: ['did:key:z6Mkalice'],
    predicates: ['read'],
    contexts: ['did:key:z6Mkrobert'],
    actors: ['did:key:z6Mkbob'],
    timestamp: Date.UTC(2026, 11, 30, 12),
    source: 'ucan',
    attributes: JSON.stringify({ ucan: 'gg==', brought_by: 'ground' }),
    signer_did: 'did:key:z6Mknode',
    ...over,
} as unknown as Attestation);

const read = (attestation: Attestation): string[] => metaFrom(attestation).map(line => line.textContent ?? '');

describe('metaFrom', () => {
    test('a line that came as a UCAN is signed by its by, brought by one, and taken in by the node', () => {
        const lines = read(written({}));
        expect(lines).toContain('signed by: did:key:z6Mkbob');
        expect(lines).toContain('brought by: ground');
        expect(lines).toContain('taken in by: did:key:z6Mknode');
        expect(lines.some(line => line.startsWith('signer:'))).toBe(false);
    });

    test('any other attestation names its signer', () => {
        const lines = read(written({ source: 'staand' }));
        expect(lines).toContain('actors: did:key:z6Mkbob');
        expect(lines).toContain('signer: did:key:z6Mknode');
        expect(lines.some(line => line.startsWith('brought by:'))).toBe(false);
    });

    test('what a writer says of itself is text', () => {
        const mark = '<img src=x onerror=alert(1)>';
        const lines = metaFrom(written({ actors: [mark], source: mark, attributes: JSON.stringify({ source_version: mark }) as never }));
        expect(lines.flatMap(line => [...line.querySelectorAll('*')])).toHaveLength(0);
        expect(lines[0].textContent).toBe(`actors: ${mark}`);
    });
});
