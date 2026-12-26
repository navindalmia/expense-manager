/**
 * Issue #214 (R5, R6): a category chosen on create, or changed on update, must be
 * enabled and visible to the caller in the expense's group (built-in, own, or
 * already used by an expense in that group). An update that keeps the expense's
 * existing category is never re-validated, so a second member can still save an
 * expense whose category is another member's or has since been disabled.
 */
import * as expenseService from '../../services/expenseService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');
jest.mock('../../utils/cleanData', () => ({ cleanData: (data: unknown) => data }));

const CREATOR_ID = 1;
const MEMBER_ID = 2;
const GROUP_ID = 7;
const OWN_ID = 10;
const FOREIGN_USED_ID = 11;
const FOREIGN_UNUSED_ID = 12;
const OWN_DISABLED_ID = 13;
const EXISTING_FOREIGN_DISABLED_ID = 14;

const categories: Record<number, { id: number; userId: number | null; isActive: boolean }> = {
  [OWN_ID]: { id: OWN_ID, userId: MEMBER_ID, isActive: true },
  [FOREIGN_USED_ID]: { id: FOREIGN_USED_ID, userId: CREATOR_ID, isActive: true },
  [FOREIGN_UNUSED_ID]: { id: FOREIGN_UNUSED_ID, userId: CREATOR_ID, isActive: true },
  [OWN_DISABLED_ID]: { id: OWN_DISABLED_ID, userId: MEMBER_ID, isActive: false },
  [EXISTING_FOREIGN_DISABLED_ID]: { id: EXISTING_FOREIGN_DISABLED_ID, userId: CREATOR_ID, isActive: false },
};
// category ids that have at least one expense in GROUP_ID
const usedInGroup = new Set<number>([FOREIGN_USED_ID, EXISTING_FOREIGN_DISABLED_ID]);

const group = {
  id: GROUP_ID,
  name: 'G',
  isActive: true,
  createdById: CREATOR_ID,
  members: [{ id: CREATOR_ID }, { id: MEMBER_ID }],
};

function create(categoryId: number) {
  return expenseService.createExpense({
    title: 'Padel',
    amount: 10,
    groupId: GROUP_ID,
    paidById: MEMBER_ID,
    categoryId,
    expenseDate: new Date().toISOString(),
  });
}

describe('issue #214: category pick guard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.group.findUnique as jest.Mock).mockResolvedValue(group);
    (prisma.currency.findUnique as jest.Mock).mockResolvedValue({ id: 1, code: 'GBP', label: 'GBP' });
    (prisma.category.findUnique as jest.Mock).mockImplementation(({ where }: { where: { id: number } }) =>
      Promise.resolve(categories[where.id] ?? null)
    );
    (prisma.expense.findFirst as jest.Mock).mockImplementation(
      ({ where }: { where: { groupId: number; categoryId: number } }) =>
        Promise.resolve(where.groupId === GROUP_ID && usedInGroup.has(where.categoryId) ? { id: 99 } : null)
    );
    (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });
    (prisma.expense.update as jest.Mock).mockResolvedValue({ id: 1 });
    (prisma.expense.findUnique as jest.Mock).mockResolvedValue({
      id: 1,
      amount: 10,
      splitType: 'EQUAL',
      splitAmount: [],
      splitPercentage: [],
      categoryId: EXISTING_FOREIGN_DISABLED_ID,
      group,
      splitWith: [],
    });
  });

  it('should reject creating an expense with a disabled own category', async () => {
    await expect(create(OWN_DISABLED_ID)).rejects.toThrow('CATEGORY.NOT_FOUND');
    expect(prisma.expense.create).not.toHaveBeenCalled();
  });

  it('should reject creating with another member\'s category that no expense in this group uses', async () => {
    await expect(create(FOREIGN_UNUSED_ID)).rejects.toThrow('CATEGORY.NOT_FOUND');
    expect(prisma.expense.create).not.toHaveBeenCalled();
  });

  it('should accept creating with another member\'s category already used in this group', async () => {
    await create(FOREIGN_USED_ID);
    expect(prisma.expense.create).toHaveBeenCalled();
  });

  it('should accept creating with the caller\'s own active category', async () => {
    await create(OWN_ID);
    expect(prisma.expense.create).toHaveBeenCalled();
  });

  it('should reject updating to a disabled category', async () => {
    await expect(expenseService.updateExpense(1, MEMBER_ID, { categoryId: OWN_DISABLED_ID })).rejects.toThrow(
      'CATEGORY.NOT_FOUND'
    );
    expect(prisma.expense.update).not.toHaveBeenCalled();
  });

  it('should accept updating to another member\'s category used in the group', async () => {
    await expenseService.updateExpense(1, MEMBER_ID, { categoryId: FOREIGN_USED_ID });
    expect(prisma.expense.update).toHaveBeenCalled();
  });

  it('should save an update that resubmits the unchanged (foreign, disabled) category without validating it', async () => {
    await expenseService.updateExpense(1, MEMBER_ID, { categoryId: EXISTING_FOREIGN_DISABLED_ID, title: 'Renamed' });
    expect(prisma.expense.update).toHaveBeenCalled();
    expect(prisma.category.findUnique).not.toHaveBeenCalled();
  });
});
