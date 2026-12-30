/**
 * Issue #214: the disable route passed Number(req.params.id) straight to the
 * service, so a non-numeric id reached the database instead of failing as
 * invalid input, unlike rename and enable.
 */
import { Request, Response } from 'express';
import { ZodError } from 'zod';
import * as categoryController from '../../controllers/categoryController';
import * as categoryService from '../../services/categoryService';

jest.mock('../../services/categoryService');

describe('issue #214: disable category id validation', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(['abc', '0', '-1', '1.5'])('should reject id %s without calling the service', async (id) => {
    const req = { user: { id: 1 }, params: { id } } as unknown as Request;
    const next = jest.fn();

    await categoryController.disableCategory(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(expect.any(ZodError));
    expect(categoryService.disableCategory).not.toHaveBeenCalled();
  });
});
