/**
 * Issue #214 (#1): a same-name winner that commits after the first lookup but before
 * the insert (no P2002 is ever raised) must be returned, not duplicated.
 */
import * as categoryService from '../../services/categoryService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const USER_ID = 1;

describe('issue #214: pre-insert same-name re-check', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);
  });

  it('should return a winner that committed before the insert without any P2002 and never insert', async () => {
    const winner = { id: 51, code: 'CUSTOM_PADEL', label: 'Padel', userId: USER_ID, isActive: true };
    (prisma.category.findMany as jest.Mock)
      .mockResolvedValueOnce([]) // first active-visible lookup: none yet
      .mockResolvedValueOnce([]) // own disabled: none
      .mockResolvedValueOnce([winner]); // pre-insert re-lookup after generateUniqueCode

    const { category, created } = await categoryService.createCategory(USER_ID, 'Padel');

    expect(category.id).toBe(51);
    expect(created).toBe(false);
    expect(prisma.category.create).not.toHaveBeenCalled();
  });
});
