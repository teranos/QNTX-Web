/**
 * Error Element - Diagnostic panel for failed element rendering
 *
 * Error elements are ephemeral - they exist only in the DOM to show
 * diagnostic information and are never persisted to state.
 *
 * When an element fails to render (e.g., result element missing execution data),
 * an error element is spawned in its place with diagnostic context.
 */

import type { Element } from '@teranos/elements';
import { SO } from '../../sym';
import { log, SEG } from '../../logger';
import { uiState } from '../../state/ui';
import { applyCanvasElementLayout, storeCleanup, setupElementResizeObserver, runCleanup } from '@teranos/elements';
import { createPromptElement } from './prompt-element';
import { errorWindow } from './error-window';

/**
 * Error context for diagnostic display
 */
export interface ErrorContext {
    /** Type of error (e.g., "missing_data", "parse_failed") */
    type: string;
    /** Human-readable error message */
    message: string;
    /** Additional diagnostic data */
    details?: Record<string, unknown>;
}

/**
 * Create an error element showing diagnostic information
 *
 * Error elements are ephemeral - not added to uiState, exist only in DOM.
 * They provide in-canvas error feedback with dismiss functionality.
 *
 * @param failedElementId - ID of the element that failed to render
 * @param failedSymbol - Symbol of the failed element
 * @param position - Position where error element should appear
 * @param error - Error context with diagnostic info
 */
export function createErrorElement(
    failedElementId: string,
    failedSymbol: string,
    position: { x: number; y: number },
    error: ErrorContext
): HTMLElement {
    const lines = [
        `Failed Element: ${failedSymbol}`,
        `ID: ${failedElementId}`,
        `Position: (${position.x}, ${position.y})`,
        '',
        `Error Type: ${error.type}`,
        `Message: ${error.message}`,
    ];

    if (error.details) {
        lines.push('', 'Details:');
        for (const [key, value] of Object.entries(error.details)) {
            lines.push(`  ${key}: ${JSON.stringify(value)}`);
        }
    }

    // 「[Opus 5.5] The error window (error-window.ts), which a chat's slow opening is drawn as too: what is the canvas's here is」
    // 「[Opus 5.5] its place on the canvas, the press that makes it a prompt, and what its dismiss removes.」
    const { element, bar: header, body: content } = errorWindow({
        severity: 'error',
        title: 'Element Rendering Error',
        text: lines.join('\n'),
        presses: [{
            glyph: '⟶',
            title: 'Convert to prompt for debugging',
            does: async (convertBtn) => {
                try {
                    await convertErrorToPrompt(element, failedElementId, failedSymbol, error);
                } catch (err) {
                    // 「[Opus 5.5] Visual feedback on conversion failure」
                    convertBtn.textContent = '⚠';
                    convertBtn.title = `Conversion failed: ${err instanceof Error ? err.message : String(err)}`;
                    setTimeout(() => {
                        convertBtn.textContent = '⟶';
                        convertBtn.title = 'Convert to prompt for debugging';
                    }, 3000);
                }
            },
        }],
        dismiss: {
            title: 'Dismiss and remove broken element from state',
            does: () => {
                // 「[Opus 5.5] Remove the broken element from state」
                uiState.removeCanvasElement(failedElementId);
                // 「[Opus 5.5] Clean up event listeners before removing from DOM」
                runCleanup(element);
                element.remove();
                log.info(SEG.ELEMENT, `[ErrorElement] Dismissed and removed broken element ${failedElementId}`);
            },
        },
    });
    element.classList.add('canvas-error-element', 'canvas-element');
    const errorId = `error-${crypto.randomUUID()}`;
    element.dataset.elementId = errorId;
    element.dataset.symbol = 'error';
    const buttonSection = header.querySelector('.title-bar-presses')!;

    // 「[Opus 5.5] Apply canvas layout with minHeight for auto-sizing」
    applyCanvasElementLayout(element, { x: position.x, y: position.y, width: 420, height: 150, useMinHeight: true });

    // Set up ResizeObserver for auto-sizing to content
    setupElementResizeObserver(element, content, `Error ${errorId}`);

    // Make draggable via header (manual implementation - no uiState persistence)
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let elementStartX = position.x;
    let elementStartY = position.y;

    header.addEventListener('mousedown', (e) => {
        // Don't start drag if clicking on buttons
        if (buttonSection.contains(e.target as Node)) return;

        isDragging = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        elementStartX = parseInt(element.style.left) || position.x;
        elementStartY = parseInt(element.style.top) || position.y;
        e.preventDefault();
    });

    const handleMouseMove = (e: MouseEvent) => {
        if (!isDragging) return;
        const container = element.parentElement;
        if (!container) return;

        const deltaX = e.clientX - dragStartX;
        const deltaY = e.clientY - dragStartY;
        const newX = elementStartX + deltaX;
        const newY = elementStartY + deltaY;

        element.style.left = `${newX}px`;
        element.style.top = `${newY}px`;
    };

    const handleMouseUp = () => {
        if (isDragging) {
            isDragging = false;
            log.debug(SEG.ELEMENT, '[ErrorElement] Drag ended (not persisted - ephemeral)');
        }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    // Store cleanup function for drag handlers
    storeCleanup(element, () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
    });

    return element;
}


/**
 * Convert error element to prompt element with debugging template
 */
async function convertErrorToPrompt(
    errorElement: HTMLElement,
    failedElementId: string,
    failedSymbol: string,
    error: ErrorContext
): Promise<void> {
    const container = errorElement.parentElement;
    if (!container) {
        log.error(SEG.ELEMENT, '[ErrorElement] Cannot convert - no parent container');
        return;
    }

    const canvasRect = container.getBoundingClientRect();
    const errorRect = errorElement.getBoundingClientRect();
    const x = Math.round(errorRect.left - canvasRect.left);
    const y = Math.round(errorRect.top - canvasRect.top);
    const width = Math.round(errorRect.width);
    const height = Math.round(errorRect.height);

    // Create debugging prompt template
    const promptTemplate = [
        '---',
        'model: "anthropic/claude-haiku-4.5"',
        'temperature: 0.7',
        'max_tokens: 2000',
        '---',
        '',
        '# Debug Error',
        '',
        `## Failed Element: ${failedSymbol}`,
        `Element ID: ${failedElementId}`,
        '',
        `## Error Type: ${error.type}`,
        `Message: ${error.message}`,
        '',
        '## Details',
        error.details ? Object.entries(error.details).map(([k, v]) => `- ${k}: ${JSON.stringify(v)}`).join('\n') : 'No additional details',
        '',
        '## Investigation',
        '',
        'Help me debug this error. What should I check?',
    ].join('\n');

    try {
        // Create new prompt element
        const promptItem: Element = {
            id: `prompt-${crypto.randomUUID()}`,
            title: 'Debug Prompt',
            symbol: SO,
            x, y, width, height,
            renderContent: () => {
                const el = document.createElement('div');
                el.textContent = 'Prompt element';
                return el;
            }
        };

        // Add to uiState BEFORE createPromptElement (setupPromptElement reads content from uiState)
        uiState.addCanvasElement({
            id: promptItem.id,
            symbol: SO,
            x, y, width, height,
            content: promptTemplate,
        });

        // Create and append prompt element
        const promptElement = await createPromptElement(promptItem);

        // Only remove error element after successful prompt creation
        uiState.removeCanvasElement(failedElementId);
        runCleanup(errorElement);
        errorElement.remove();

        container.appendChild(promptElement);

        log.info(SEG.ELEMENT, `[ErrorElement] Converted error to debug prompt ${promptItem.id}`);
    } catch (err) {
        log.error(SEG.ELEMENT, '[ErrorElement] Failed to convert to prompt:', err);
        // Re-throw to allow caller to provide user feedback
        throw err;
    }
}
