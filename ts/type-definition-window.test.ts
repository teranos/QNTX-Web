import { describe, test, expect, beforeEach } from 'vitest';
import { endsOf, getFieldInfo, openTypeDefinition, renderEditContent } from './type-definition-window';

describe('TypeDefinitionWindow', () => {
    beforeEach(() => {
        // Reset by opening a blank type (openTypeDefinition clears state)
    });

    test('marks fields from rich_string_fields as searchable', () => {
        openTypeDefinition('restaurant', {
            name: 'restaurant',
            label: 'Restaurant',
            color: '#e74c3c',
            rich_string_fields: ['name', 'cuisine_type'],
            array_fields: []
        });

        expect(getFieldInfo('name')?.isRichString).toBe(true);
        expect(getFieldInfo('cuisine_type')?.isRichString).toBe(true);
    });

    test('marks fields from array_fields as arrays', () => {
        openTypeDefinition('menu_item', {
            name: 'menu_item',
            label: 'Menu Item',
            color: '#f39c12',
            rich_string_fields: [],
            array_fields: ['allergens']
        });

        expect(getFieldInfo('allergens')?.isArray).toBe(true);
    });

    test('preserves both rich and array field types', () => {
        openTypeDefinition('food_review', {
            name: 'food_review',
            label: 'Food Review',
            color: '#9b59b6',
            rich_string_fields: ['review_text', 'reviewer_name'],
            array_fields: ['tags']
        });

        expect(getFieldInfo('review_text')?.isRichString).toBe(true);
        expect(getFieldInfo('reviewer_name')?.isRichString).toBe(true);
        expect(getFieldInfo('tags')?.isArray).toBe(true);
    });

    test('a type that names where its attestations start and end shows both as fields', () => {
        openTypeDefinition('employed', {
            name: 'employed',
            label: 'Employed',
            color: '#2ecc71',
            rich_string_fields: [],
            array_fields: [],
            start_field: 'from',
            end_field: 'until',
        });

        expect(getFieldInfo('from')?.name).toBe('from');
        expect(getFieldInfo('until')?.name).toBe('until');
    });

    test('ends are posted both or neither', () => {
        const type = { name: 'employed', label: 'Employed', color: '#2ecc71' };
        expect(endsOf({ ...type, start_field: 'from', end_field: 'until' })).toEqual({ start_field: 'from', end_field: 'until' });
        expect(endsOf({ ...type, start_field: null, end_field: null })).toEqual({});
        expect(endsOf(type)).toEqual({});
        expect(() => endsOf({ ...type, start_field: 'from' })).toThrow('both or neither');
        expect(() => endsOf({ ...type, end_field: 'until' })).toThrow('both or neither');
    });

    test('a field pressed shows what it is as checkboxes, and a tick makes it so', () => {
        openTypeDefinition('garden', {
            name: 'garden', label: 'Garden', color: '#2ecc71',
            rich_string_fields: ['notes'], array_fields: ['beds'], start_field: 'planted', end_field: 'picked',
        });
        const container = renderEditContent();
        document.body.appendChild(container);
        const box = (id: string) => container.querySelector<HTMLInputElement>(`[data-checkbox="${id}"] input`)!;
        const ticks = () => ['searchable', 'array', 'start', 'end'].map((id) => box(id).checked);
        const drawn = (id: string) => box(id).style.getPropertyValue('background-image').includes('url(');

        container.querySelector<HTMLElement>('.field-item[data-field="notes"]')!.click();
        expect(ticks()).toEqual([true, false, false, false]);
        expect(drawn('searchable')).toBe(true);
        expect(box('searchable').labels![0].textContent).toBe('Searchable');

        container.querySelector<HTMLElement>('.field-item[data-field="planted"]')!.click();
        expect(ticks()).toEqual([false, false, true, false]);
        expect(drawn('searchable')).toBe(false);

        box('array').click();
        expect(getFieldInfo('planted')?.isArray).toBe(true);
        container.remove();
    });

    test('drawn twice, each ticks its own', () => {
        openTypeDefinition('garden', { name: 'garden', label: 'Garden', color: '#2ecc71', rich_string_fields: ['notes'], array_fields: [] });
        const first = renderEditContent();
        renderEditContent();
        first.querySelector<HTMLElement>('.field-item[data-field="notes"]')!.click();
        expect(first.querySelector<HTMLInputElement>('[data-checkbox="searchable"] input')!.checked).toBe(true);
    });
});
