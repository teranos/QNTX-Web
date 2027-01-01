/**
 * 「[Opus 5.6] A picture on the canvas (picture-element.ts).」
 *
 * "nowhere do I see anything about putting an image on a canvas."
 *
 * 「[Opus 5.6] Personas:」
 * 「[Opus 5.6] - Tim: Happy path — an image dropped is a picture, named by its bytes」
 * 「[Opus 5.6] - Spike: Edge cases — another file is the document it was; a node that names no bytes; content that does not read」
 * 「[Opus 5.6] - Jenny: Complex scenarios — beside a prompt it is sent along, as a document is」
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { Doc, Picture } from '../../sym';
import { getElementTypeBySymbol } from './element-registry';
import { MELDABILITY } from './meld/meldability';
import { createPictureElement, droppedAs } from './picture-element';

const ASSET = `sha256:${'d4'.repeat(32)}`;
const kept = (more: object) => ({ id: 'file-1', filename: 'shed.png', content_type: 'image/png', size: 9, ...more });
afterEach(() => document.body.replaceChildren());

describe('Tim: an image dropped', () => {
    test('it is a picture, by the name of its bytes', () => {
        const { symbol, content } = droppedAs(kept({ asset: ASSET }), '.png');
        expect(symbol).toBe(Picture);
        expect(JSON.parse(content)).toEqual({ url: ASSET, fileId: 'file-1', filename: 'shed.png', ext: '.png' });
    });
    test('what draws one is in the registry, and the picture is the element: no bar over it', () => {
        expect(getElementTypeBySymbol(Picture)?.render).toBe(createPictureElement);
        const { content } = droppedAs(kept({ asset: ASSET }), '.png');
        const element = createPictureElement({ id: 'p', title: 'shed.png', symbol: Picture, x: 5, y: 6, content, renderContent: () => document.createElement('div') });
        document.body.append(element);
        expect(element.querySelector('[data-image]')).not.toBeNull();
        expect(element.querySelector('.title-bar')).toBeNull();
        expect(element.textContent).toContain('shed.png');
    });
});

describe('Jenny: beside a prompt', () => {
    test('it melds where a document does, and is sent along as one is', () => {
        const { 'canvas-doc-element': doc, 'canvas-picture-element': picture } = MELDABILITY;
        expect(picture!.map((each) => each.direction)).toEqual(doc!.map((each) => each.direction));
        for (const [i, each] of picture!.entries()) expect(each.targets).toEqual(doc![i]!.targets);
        expect(MELDABILITY['canvas-subcanvas-element']!.every((each) => each.targets.includes('canvas-picture-element'))).toBe(true);
        // 「[Opus 5.6] What prompt-element.ts and element-followup.ts read of a melded file.」
        expect(JSON.parse(droppedAs(kept({ asset: ASSET }), '.png').content)).toMatchObject({ fileId: 'file-1', ext: '.png' });
    });
});

describe('Spike: what is no such thing', () => {
    test('another file is the document it was', () => {
        const { symbol, content } = droppedAs(kept({ filename: 'plan.pdf', content_type: 'application/pdf', asset: ASSET }), '.pdf');
        expect(symbol).toBe(Doc);
        expect(JSON.parse(content)).toEqual({ fileId: 'file-1', filename: 'plan.pdf', ext: '.pdf' });
    });
    test('a node that names no bytes has it by its id', () => {
        expect(JSON.parse(droppedAs(kept({}), '.png').content)).toEqual({ url: 'file-1.png', fileId: 'file-1', filename: 'shed.png', ext: '.png' });
    });
    test('content that names no picture says so', () => {
        expect(() => createPictureElement({ id: 'p', title: 'x', symbol: Picture, content: '{}', renderContent: () => document.createElement('div') })).toThrow('names no picture');
    });
});
