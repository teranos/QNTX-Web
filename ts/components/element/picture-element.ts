/**
 * 「[Opus 5.6] Picture Element (▨) — a picture on the canvas.」
 *
 * "nowhere do I see anything about putting an image on a canvas."
 *
 * 「[Opus 5.6] The picture is the element (media-assets imagePlaced): dragged by itself, resized in its own shape.」
 * 「[Opus 5.6] The canvas keeps which one it is, by the name of its bytes (ADR-058), and the node keeps the bytes.」
 */

import type { Element } from '@teranos/elements';
import { imagePlaced } from 'media-assets';
import type { FileUploadResult } from '../../api/files';
import { pictureBytes } from '../../api/pictures';
import { Doc, Picture } from '../../sym';

/** What the canvas keeps of one. */
interface PictureContent {
    url: string;
    fileId: string;
    filename: string;
    ext: string;
}

/** The node answers the name of the bytes as well; the generated type is from before it did. */
type Kept = FileUploadResult & { asset?: string };

/** What a file dropped on the canvas becomes there: an image is itself, and anything else a document. */
export function droppedAs(kept: Kept, ext: string): { symbol: string; content: string } {
    // 「[Opus 5.6] What the doc element reads back out of the canvas. The module that draws it is published, so this shape is the」
    // 「[Opus 5.6] contract between the drop and whatever is registered. A prompt reads it too, of a file melded to it.」
    const file = { fileId: kept.id, filename: kept.filename, ext };
    if (!kept.content_type.startsWith('image/')) return { symbol: Doc, content: JSON.stringify(file) };
    const picture: PictureContent = { url: kept.asset || `${kept.id}${ext}`, ...file };
    return { symbol: Picture, content: JSON.stringify(picture) };
}

export function createPictureElement(item: Element): HTMLElement {
    const said = JSON.parse(item.content || '{}') as Partial<PictureContent>;
    if (!said.url) throw new Error(`${item.id} names no picture: ${item.content}`);
    return imagePlaced({
        item,
        className: 'canvas-picture-element',
        url: said.url,
        description: said.filename ?? item.title,
        images: { get: pictureBytes },
        logLabel: 'Picture',
    }).element;
}
