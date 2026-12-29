/**
 * Category Controller
 *
 * HTTP handlers for category listing and custom-category management.
 * Validates input via Zod, calls the service layer, returns JSON.
 */

import { Request, Response, NextFunction } from 'express';
import * as categoryService from '../services/categoryService';
import {
  validateCreateCategoryInput,
  validateListCategoriesQuery,
  validateRenameCategoryInput,
} from '../schemas/categorySchema';
import { validateIdParam, validateIncludeDisabledQuery } from '../schemas/themeSchema';

/**
 * GET /api/categories
 *
 * Returns the system categories plus the caller's own active custom
 * categories. With ?groupId=, also the categories used in that group
 * (the caller must be a member).
 */
export async function getCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { groupId } = validateListCategoriesQuery(req.query);
    const categories = await categoryService.listCategories(userId, groupId);

    res.status(200).json({
      statusCode: 200,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/categories
 *
 * Create a custom category owned by the calling user, or return the existing
 * one with the same name (optionally in the context of groupId in the body).
 * Responds 201 for a new row, 200 for a matched or reactivated one.
 */
export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const validated = validateCreateCategoryInput(req.body);
    const userId = req.user!.id;

    const { category, created } = await categoryService.createCategory(userId, validated.label, validated.groupId);

    // 201 only for a newly inserted row; an existing or reactivated match is 200.
    const statusCode = created ? 201 : 200;
    res.status(statusCode).json({
      statusCode,
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/categories/:id/disable
 *
 * Disable (not delete) a custom category the calling user owns.
 */
export async function disableCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const categoryId = validateIdParam(req.params);

    const category = await categoryService.disableCategory(userId, categoryId);

    res.status(200).json({
      statusCode: 200,
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/categories/usage[?includeDisabled=true]
 *
 * Built-ins and own categories with group and expense counts.
 */
export async function getCategoryUsage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const includeDisabled = validateIncludeDisabledQuery(req.query);
    const usage = await categoryService.getCategoryUsage(userId, includeDisabled);

    res.status(200).json({ statusCode: 200, data: usage });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/categories/:id
 *
 * Rename a category the calling user owns.
 */
export async function renameCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const categoryId = validateIdParam(req.params);
    const { label } = validateRenameCategoryInput(req.body);

    const category = await categoryService.renameCategory(userId, categoryId, label);

    res.status(200).json({ statusCode: 200, data: category });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/categories/:id/enable
 *
 * Re-enable a category the calling user owns.
 */
export async function enableCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const categoryId = validateIdParam(req.params);

    const category = await categoryService.enableCategory(userId, categoryId);

    res.status(200).json({ statusCode: 200, data: category });
  } catch (error) {
    next(error);
  }
}
