/**
 * Issue #214 (#1): a whitespace-only category label must never create a blank row.
 * The schema trims before checking length, and the service refuses an empty
 * normalized name even if the schema is bypassed.
 */
import { Request, Response, NextFunction } from 'express';
import { createCategory as createCategoryHandler } from '../../controllers/categoryController';
import * as categoryService from '../../services/categoryService';
import { createCategorySchema } from '../../schemas/categorySchema';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

describe('issue #214: blank category label', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should reject a whitespace-only label in the schema', () => {
    expect(createCategorySchema.safeParse({ label: '   ' }).success).toBe(false);
  });

  it('should accept a label of exactly 50 chars and reject 51', () => {
    expect(createCategorySchema.safeParse({ label: 'a'.repeat(50) }).success).toBe(true);
    expect(createCategorySchema.safeParse({ label: 'a'.repeat(51) }).success).toBe(false);
  });

  it('should forward a ZodError and not call the service for a whitespace-only body', async () => {
    const spy = jest.spyOn(categoryService, 'createCategory');
    const next = jest.fn() as NextFunction;
    const req = { body: { label: '   ' }, user: { id: 1 } } as unknown as Request;
    await createCategoryHandler(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ name: 'ZodError' }));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('should throw a 400 AppError and never insert when the normalized name is empty', async () => {
    await expect(categoryService.createCategory(1, '   ')).rejects.toMatchObject({
      statusCode: 400,
      message: 'CATEGORY.LABEL_REQUIRED',
    });
    expect(prisma.category.create).not.toHaveBeenCalled();
  });
});
