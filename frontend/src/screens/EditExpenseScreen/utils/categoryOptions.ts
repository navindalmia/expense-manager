/**
 * Category picker data for the Add/Edit Expense screen (plan #214, KTD10).
 *
 * - displayCategories: used to render the selected label. Always contains the
 *   expense's own category, even when it is disabled or another member's.
 * - pickerCategories: what the user may choose. A category not in the fetched
 *   set is offered only while it is active. If its name is already listed, it
 *   takes that row's place: the name shows once and the selection keeps its id.
 *   The same applies to the selected category, however it was selected.
 * - retained: categories the user picked or was suggested, plus every list
 *   fetched earlier. They stay resolvable for the label even after a refresh
 *   drops them or name de-dup hides them, but are never offered as picks.
 */

import type { Category } from '../../../services/categoryService';

interface CategoryOptions {
  displayCategories: Category[];
  pickerCategories: Category[];
}

// Mirror of backend lib/normalizeName.ts INVISIBLE_CHARS: keep identical.
const INVISIBLE_CHARS = /[\p{Cf}\u180E\u200B-\u200D\u2060\uFEFF]/gu;

const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;

export function nameKey(label: string): string {
  return label.replace(INVISIBLE_CHARS, '').replace(IGNORABLE, '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function dedupeById(categories: Category[]): Category[] {
  const seen = new Set<number>();
  return categories.filter((c) => !seen.has(c.id) && seen.add(c.id));
}

export function buildCategoryOptions(
  fetched: Category[],
  created: Category[],
  current: Category | null | undefined,
  retained: Category[] = [],
  selectedId: number | null = null
): CategoryOptions {
  // A created row can be an existing one the list hid behind a same-named row.
  const listed = new Set(fetched.map((c) => nameKey(c.label)));
  const pickerCategories = dedupeById([...fetched, ...created.filter((c) => !listed.has(nameKey(c.label)))]);
  const displayCategories = dedupeById([...pickerCategories, ...created]);

  if (current && !displayCategories.some((c) => c.id === current.id)) {
    displayCategories.push(current);
    if (current.isActive !== false) {
      const twin = pickerCategories.findIndex((c) => nameKey(c.label) === nameKey(current.label));
      if (twin === -1) {
        pickerCategories.push(current);
      } else {
        pickerCategories[twin] = current;
      }
    }
  }

  for (const category of retained) {
    if (!displayCategories.some((c) => c.id === category.id)) {
      displayCategories.push(category);
    }
  }

  const selected = displayCategories.find((c) => c.id === selectedId);
  if (selected && selected.isActive !== false && !pickerCategories.some((c) => c.id === selected.id)) {
    const twin = pickerCategories.findIndex((c) => nameKey(c.label) === nameKey(selected.label));
    if (twin !== -1) pickerCategories[twin] = selected;
  }

  return { displayCategories, pickerCategories };
}
