/**
 * Category picker data for the Add/Edit Expense screen (plan #214, KTD10).
 *
 * - displayCategories: used to render the selected label. Always contains the
 *   expense's own category, even when it is disabled or another member's.
 * - pickerCategories: what the user may choose. A category not in the fetched
 *   set is offered only while it is active, and never as a second row for a
 *   name already listed.
 */

import type { Category } from '../../../services/categoryService';

export interface CategoryOptions {
  displayCategories: Category[];
  pickerCategories: Category[];
}

function nameKey(label: string): string {
  return label.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function dedupeById(categories: Category[]): Category[] {
  const seen = new Set<number>();
  return categories.filter((c) => !seen.has(c.id) && seen.add(c.id));
}

export function buildCategoryOptions(
  fetched: Category[],
  created: Category[],
  current: Category | null | undefined
): CategoryOptions {
  const pickerCategories = dedupeById([...fetched, ...created]);
  const displayCategories = [...pickerCategories];

  if (current && !displayCategories.some((c) => c.id === current.id)) {
    displayCategories.push(current);
    const nameListed = pickerCategories.some((c) => nameKey(c.label) === nameKey(current.label));
    if (current.isActive !== false && !nameListed) {
      pickerCategories.push(current);
    }
  }

  return { displayCategories, pickerCategories };
}
