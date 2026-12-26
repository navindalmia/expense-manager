/**
 * Category Validation Schema
 *
 * Zod schemas for category listing and user-created custom categories.
 */

import { z } from 'zod';

const groupIdSchema = z.coerce.number().int().positive();

export const createCategorySchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Category label is required')
    .max(50, 'Category label must be less than 50 characters'),
  groupId: groupIdSchema.optional(),
});

export const listCategoriesQuerySchema = z.object({
  groupId: groupIdSchema.optional(),
});

export type CreateCategoryRequest = z.infer<typeof createCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;

export function validateCreateCategoryInput(data: unknown): CreateCategoryRequest {
  return createCategorySchema.parse(data);
}

export function validateListCategoriesQuery(data: unknown): ListCategoriesQuery {
  return listCategoriesQuerySchema.parse(data);
}
