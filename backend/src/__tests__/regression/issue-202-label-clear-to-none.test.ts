/**
 * Issue #202: a label could not be cleared from an expense. The update schema
 * rejected `labelId: null` and updateExpense had no disconnect path for it.
 */
import * as expenseService from '../../services/expenseService';
import prisma from '../../lib/prisma';
import { updateExpenseSchema } from '../../schemas/expenseSchema';

jest.mock('../../lib/prisma');
jest.mock('../../utils/cleanData', () => ({ cleanData: (data: unknown) => data }));

describe('issue #202: clearing a label back to none', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.expense.update as jest.Mock).mockResolvedValue({ id: 1 });
    (prisma.expense.findUnique as jest.Mock).mockResolvedValue({
      id: 1,
      amount: 100,
      splitType: 'EQUAL',
      splitAmount: [],
      splitPercentage: [],
      labelId: 7,
      group: { id: 1, isActive: true, createdById: 1, members: [{ id: 1 }] },
      splitWith: [{ id: 1 }],
    });
  });

  it('should accept labelId: null in the update schema', () => {
    const result = updateExpenseSchema.safeParse({ labelId: null });
    expect(result.success).toBe(true);
    expect(result.success && result.data.labelId).toBeNull();
  });

  it('should disconnect the label without a lookup when labelId is null', async () => {
    await expenseService.updateExpense(1, 1, { labelId: null });

    expect(prisma.label.findUnique).not.toHaveBeenCalled();
    const call = (prisma.expense.update as jest.Mock).mock.calls[0][0];
    expect(call.data.label).toEqual({ disconnect: true });
  });
});
