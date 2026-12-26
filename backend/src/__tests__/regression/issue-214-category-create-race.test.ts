/**
 * Issue #214 (#3): a concurrent create of the same name must not insert a duplicate.
 * On a P2002 the name lookup is re-run and the winner's row is returned; running
 * out of retries is a clean 409, never a raw Prisma 500.
 */
import { Prisma } from '@prisma/client';
import * as categoryService from '../../services/categoryService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const USER_ID = 1;
const conflict = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' });

describe('issue #214: concurrent same-name category create', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);
  });

  it('should return the concurrent winner instead of inserting a second same-name row', async () => {
    const winner = { id: 50, code: 'CUSTOM_PADEL', label: 'padel', userId: USER_ID, isActive: true };
    (prisma.category.findMany as jest.Mock)
      .mockResolvedValueOnce([]) // active visible: none yet
      .mockResolvedValueOnce([]) // own disabled: none
      .mockResolvedValueOnce([]) // pre-insert re-lookup: still none
      .mockResolvedValueOnce([winner]); // re-resolve after P2002
    (prisma.category.create as jest.Mock).mockRejectedValueOnce(conflict());

    const { category, created } = await categoryService.createCategory(USER_ID, 'Padel');

    expect(category.id).toBe(50);
    expect(created).toBe(false);
    expect(prisma.category.create).toHaveBeenCalledTimes(1);
  });

  it('should throw a 409 AppError when every insert attempt collides', async () => {
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.create as jest.Mock).mockRejectedValue(conflict());

    await expect(categoryService.createCategory(USER_ID, 'Padel')).rejects.toMatchObject({
      statusCode: 409,
      message: 'CATEGORY.CREATE_CONFLICT',
    });
    expect(prisma.category.create).toHaveBeenCalledTimes(categoryService.CODE_COLLISION_RETRIES);
  });
});
