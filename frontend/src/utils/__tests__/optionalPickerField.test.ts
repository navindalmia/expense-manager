import { describe, it, expect } from 'vitest';
import { NONE_OPTION_ID, withNoneOption, pickedIdOrNull, optionalIdPayload } from '../optionalPickerField';

describe('optionalPickerField', () => {
  it('should prepend the none row when building picker items', () => {
    expect(withNoneOption('No label', [{ id: 3, name: 'Work' }])).toEqual([
      { id: NONE_OPTION_ID, name: 'No label' },
      { id: 3, name: 'Work' },
    ]);
  });

  it('should map the none row to null and keep real ids', () => {
    expect(pickedIdOrNull({ id: NONE_OPTION_ID, name: 'No label' })).toBeNull();
    expect(pickedIdOrNull({ id: 5, name: 'Work' })).toBe(5);
  });

  it('should send the current id when one is selected', () => {
    expect(optionalIdPayload(5, 9, false)).toBe(5);
    expect(optionalIdPayload(5, undefined, true)).toBe(5);
  });

  it('should send null when editing and a previous value was cleared', () => {
    expect(optionalIdPayload(null, 9, false)).toBeNull();
  });

  it('should send undefined when nothing to clear or when creating', () => {
    expect(optionalIdPayload(null, null, false)).toBeUndefined();
    expect(optionalIdPayload(undefined, undefined, false)).toBeUndefined();
    expect(optionalIdPayload(null, 9, true)).toBeUndefined();
  });
});
