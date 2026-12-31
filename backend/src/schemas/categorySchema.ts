/**
 * Category Validation Schema
 *
 * Zod schemas for category listing and user-created custom categories.
 */

import { z } from 'zod';
import { normalizeName, stripInvisibleForStorage } from '../lib/normalizeName';
import { withoutEmoji } from './nameRules';

// Query-string values arrive as strings, so the query schema coerces; the JSON body
// must carry a real positive integer (no coercion of booleans or arrays).
const queryGroupIdSchema = z.coerce.number().int().positive();
const bodyGroupIdSchema = z.number().int().positive();

const labelSchema = z
  .string()
  // Strip invisible characters before trim/min so they do not count towards either.
  .transform(stripInvisibleForStorage)
  .pipe(
    withoutEmoji(
      z
        .string()
        .trim()
        .min(1, 'Category label is required')
        .max(50, 'Category label must be less than 50 characters')
        // The kept joiners and tags alone would otherwise pass as a label.
        .refine((label) => normalizeName(label) !== '', 'Category label is required')
    )
  );

export const createCategorySchema = z.object({
  label: labelSchema,
  groupId: bodyGroupIdSchema.optional(),
});

export const renameCategorySchema = z.object({ label: labelSchema });

export const listCategoriesQuerySchema = z.object({
  groupId: queryGroupIdSchema.optional(),
});

export type CreateCategoryRequest = z.infer<typeof createCategorySchema>;
type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;

export function validateCreateCategoryInput(data: unknown): CreateCategoryRequest {
  return createCategorySchema.parse(data);
}

export function validateListCategoriesQuery(data: unknown): ListCategoriesQuery {
  return listCategoriesQuerySchema.parse(data);
}

export function validateRenameCategoryInput(data: unknown): z.infer<typeof renameCategorySchema> {
  return renameCategorySchema.parse(data);
}
