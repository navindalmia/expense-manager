/**
 * Issue #214 review follow-ups: the list without a group keeps every row (old
 * builds resolve labels from it), list and create-by-name pick the same row of
 * a same-named pair, and stored labels are NFC.
 */
import * as categoryService from '../../services/categoryService';
import { validateCreateCategoryInput } from '../../schemas/categorySchema';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const USER_ID = 1;
const GROUP_ID = 7;
const row = (id: number, label: string, userId: number | null) => ({
  id, code: `C_${id}`, label, userId, isActive: true,
});
const DECOMPOSED = 'Cafe\u0301';
const COMPOSED = 'Caf\u00E9';

describe('issue #214: category review follow-ups', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.group.findUnique as jest.Mock).mockResolvedValue({
      id: GROUP_ID, isActive: true, createdById: USER_ID, members: [{ id: USER_ID }],
    });
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
  });

  it('should keep both rows of a shared name when no group is given', async () => {
    (prisma.category.findMany as jest.Mock).mockResolvedValue([row(1, 'Other', null), row(8, 'other', USER_ID)]);

    const listed = await categoryService.listCategories(USER_ID);

    expect(listed.map((c) => c.id)).toEqual([1, 8]);
  });

  it('should list the same row that create-by-name returns when two have equal precedence', async () => {
    // Label-then-id order puts the higher id first.
    (prisma.category.findMany as jest.Mock).mockImplementation(({ orderBy }: { orderBy: unknown }) => {
      const byLabel = [row(30, 'Padel', 2), row(20, 'padel', 3)];
      return Promise.resolve(Array.isArray(orderBy) ? byLabel : [...byLabel].reverse());
    });

    const listed = await categoryService.listCategories(USER_ID, GROUP_ID);
    const { category } = await categoryService.createCategory(USER_ID, 'PADEL', GROUP_ID);

    expect(listed.map((c) => c.id)).toEqual([20]);
    expect(category.id).toBe(20);
  });

  it('should store a decomposed label in NFC', async () => {
    (prisma.category.create as jest.Mock).mockImplementation(({ data }) => Promise.resolve({ id: 1, ...data }));

    await categoryService.createCategory(USER_ID, DECOMPOSED);

    expect(validateCreateCategoryInput({ label: DECOMPOSED }).label).toBe(COMPOSED);
    expect((prisma.category.create as jest.Mock).mock.calls[0][0].data.label).toBe(COMPOSED);
  });
});
