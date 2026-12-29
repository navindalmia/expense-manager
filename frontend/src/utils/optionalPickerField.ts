import type { TypeAheadItem } from '../components/TypeAheadDropdown';

/** Sentinel picker row id (real ids are positive) meaning "clear this field". */
export const NONE_OPTION_ID = 0;

/** Prepends the "none" row (e.g. "No theme", "No label") to a picker's items. */
export function withNoneOption(noneLabel: string, items: TypeAheadItem[]): TypeAheadItem[] {
  return [{ id: NONE_OPTION_ID, name: noneLabel }, ...items];
}

/** Maps a picked row to the form value: the "none" row becomes null. */
export function pickedIdOrNull(item: TypeAheadItem): number | null {
  return item.id === NONE_OPTION_ID ? null : item.id;
}

/**
 * Payload value for an optional relation id. The backend reads undefined as
 * "unchanged" and null as "clear", so null is only sent when editing an
 * expense that had a value and the user cleared it.
 */
export function optionalIdPayload(
  current: number | null | undefined,
  original: number | null | undefined,
  isCreateMode: boolean,
): number | null | undefined {
  if (current) return current;
  return !isCreateMode && original ? null : undefined;
}
