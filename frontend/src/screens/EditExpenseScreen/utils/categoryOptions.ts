/**
 * Category picker data for the Add/Edit Expense screen (plan #214, KTD10).
 *
 * - displayCategories: used to render the selected label. Always contains the
 *   expense's own category, even when it is disabled or another member's.
 * - pickerCategories: what the user may choose. A category not in the fetched
 *   set is offered only while it is active, and never as a second row for a
 *   name already listed.
 * - retained: categories the user picked or was suggested, plus every list
 *   fetched earlier. They stay resolvable for the label even after a refresh
 *   drops them or name de-dup hides them, but are never offered as picks.
 */

import type { Category } from '../../../services/categoryService';

export interface CategoryOptions {
  displayCategories: Category[];
  pickerCategories: Category[];
}

// Mirror of backend lib/normalizeName.ts INVISIBLE_CHARS: keep identical.
const INVISIBLE_CHARS = /[\p{Cf}\u180E\u200B-\u200D\u2060\uFEFF]/gu;

export function nameKey(label: string): string {
  return label.replace(INVISIBLE_CHARS, '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function dedupeById(categories: Category[]): Category[] {
  const seen = new Set<number>();
  return categories.filter((c) => !seen.has(c.id) && seen.add(c.id));
}

export function buildCategoryOptions(
  fetched: Category[],
  created: Category[],
  current: Category | null | undefined,
  retained: Category[] = []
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

  for (const category of retained) {
    if (!displayCategories.some((c) => c.id === category.id)) {
      displayCategories.push(category);
    }
  }

  return { displayCategories, pickerCategories };
}
