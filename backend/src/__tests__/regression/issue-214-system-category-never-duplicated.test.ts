/**
 * Issue #214: creating a category with a built-in's name returns the built-in.
 * No user row is inserted or reactivated, whatever the spelling variant or the
 * rows the user already has.
 */
import * as categoryService from '../../services/categoryService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const USER_ID = 1;
const GROUP_ID = 7;
const BUILT_IN = { id: 1, code: 'FOOD', label: 'Food', userId: null, isActive: true };
const OWN = { id: 40, code: 'CUSTOM_FOOD', label: 'food', userId: USER_ID, isActive: true };

const VARIANTS = [
  'Food', 'FOOD', '  food  ', 'Fo\u200Bod', '\uFEFFFood', 'Food\u2060', 'F\u00ADood',
  'Fo\u200Dod', 'Fo\u034Fod', 'Food\uFE00', 'Food\u3164',
];

function seed(rows: (typeof BUILT_IN | typeof OWN)[]): void {
  (prisma.category.findMany as jest.Mock).mockImplementation(
    ({ where }: { where: { userId?: number; isActive: boolean } }) =>
      Promise.resolve(
        rows.filter((r) => r.isActive === where.isActive && (where.userId === undefined || r.userId === where.userId))
      )
  );
}

describe.each([
  ['without a group', undefined],
  ['in a group', GROUP_ID],
])('issue #214: built-in category name %s', (_name, groupId) => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.group.findUnique as jest.Mock).mockResolvedValue({
      id: GROUP_ID, isActive: true, createdById: USER_ID, members: [],
    });
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);
  });

  it.each([
    ['no own row', [BUILT_IN]],
    ['an active own row', [BUILT_IN, OWN]],
    ['a disabled own row', [BUILT_IN, { ...OWN, isActive: false }]],
  ])('should return the built-in when the user has %s', async (_state, rows) => {
    seed(rows);

    for (const variant of VARIANTS) {
      const { category, created } = await categoryService.createCategory(USER_ID, variant, groupId);
      expect([variant, category.id, category.isBuiltIn, created]).toEqual([variant, BUILT_IN.id, true, false]);
    }

    expect(prisma.category.create).not.toHaveBeenCalled();
    expect(prisma.category.update).not.toHaveBeenCalled();
  });
});
