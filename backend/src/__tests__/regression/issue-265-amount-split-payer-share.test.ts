import * as groupService from '../../services/groupService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const PAYER = 1;
const OTHER = 2;

async function personalTotal(memberIds: number[], splitAmount: number[], userId: number): Promise<number> {
  const splitWith = memberIds.map((id) => ({ id }));
  (prisma.group.findMany as jest.Mock).mockResolvedValue([
    {
      id: 1,
      createdById: PAYER,
      members: [{ id: PAYER }, { id: OTHER }],
      expenses: [
        { amount: 100, splitType: 'AMOUNT', splitPercentage: null, splitAmount, splitWith, paidById: PAYER },
      ],
    },
  ]);
  return (await groupService.getUserGroups(userId))[0]!.userPersonalTotal;
}

describe('regression #265: payer share in an AMOUNT split', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should give a payer who is in the split their own entered amount', async () => {
    expect(await personalTotal([PAYER, OTHER], [40, 60], PAYER)).toBe(40);
    expect(await personalTotal([OTHER, PAYER], [60, 40], PAYER)).toBe(40);
    expect(await personalTotal([PAYER, OTHER], [40, 60], OTHER)).toBe(60);
  });

  it('should keep the remainder for a payer who is not in the split', async () => {
    expect(await personalTotal([OTHER], [100], PAYER)).toBe(0);
    expect(await personalTotal([OTHER], [70], PAYER)).toBe(30);
  });
});
