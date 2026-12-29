/**
 * Fake of the pick guard's `category.findFirst`: evaluates the real where clause
 * against in-memory rows, so rejection cases still depend on the predicate.
 */
import prisma from '../../lib/prisma';

export interface FakeCategory {
  id: number;
  userId: number | null;
  isActive: boolean;
}

interface PickWhere {
  id: number;
  isActive: boolean;
  OR: { userId?: number | null; expenses?: { some: { groupId: number } } }[];
}

export function mockCategoryPick(
  rows: FakeCategory[],
  usedInGroup: { groupId: number; categoryId: number }[] = []
): void {
  (prisma.category.findFirst as jest.Mock).mockImplementation(({ where }: { where: PickWhere }) => {
    const row = rows.find((r) => r.id === where.id && r.isActive === where.isActive);
    const visible =
      row !== undefined &&
      where.OR.some(({ userId, expenses }) =>
        expenses
          ? usedInGroup.some((u) => u.categoryId === row.id && u.groupId === expenses.some.groupId)
          : userId === row.userId
      );
    return Promise.resolve(visible ? { id: row.id } : null);
  });
}
