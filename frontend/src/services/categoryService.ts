/**
 * Category Service
 * 
 * Service layer for fetching expense categories from backend.
 * Abstracts HTTP calls to backend /api/categories endpoint.
 * Provides typed interface for category data.
 */

import { http } from '../api/http';

/**
 * Category entity from backend.
 * Categorizes expenses (e.g., FOOD, TRAVEL, ENTERTAINMENT).
 *
 * The flags come from the category list/create endpoints; an expense's embedded
 * `category` carries only id, code, label and isActive.
 */
export interface Category {
  id: number;
  code: string;
  label: string;
  isActive?: boolean;
  isBuiltIn?: boolean;
  isOwn?: boolean;
}

/**
 * Fetch the categories the user can pick from the backend.
 *
 * GET /api/categories[?groupId=]
 *
 * Built-ins and the user's own categories, plus (with groupId) categories other
 * members already use in that group. Used by expense creation/editing forms.
 *
 * Example:
 * const categories = await getCategories(groupId);
 */
export async function getCategories(groupId?: number): Promise<Category[]> {
  const response = await http.get<{ statusCode: number; data: Category[] }>('/categories', {
    params: groupId !== undefined ? { groupId } : {},
  });
  return response.data.data;
}

/**
 * Create a custom category owned by the current user (KTD7), or get back the
 * existing category with the same name (case/space-insensitive).
 *
 * POST /api/categories
 */
export async function createCategory(label: string, groupId?: number): Promise<Category> {
  const response = await http.post<{ statusCode: number; data: Category }>('/categories', {
    label,
    ...(groupId !== undefined ? { groupId } : {}),
  });
  return response.data.data;
}

/** A category row on the Manage Categories screen, with the caller's usage counts. */
export interface CategoryUsage extends Category {
  isActive: boolean;
  isBuiltIn: boolean;
  isOwn: boolean;
  groupCount: number;
  expenseCount: number;
}

/**
 * Built-ins and the user's own categories with usage counts.
 * `includeDisabled` also returns the user's own disabled categories.
 *
 * GET /api/categories/usage[?includeDisabled=true]
 */
export async function getCategoryUsage(options: { includeDisabled?: boolean } = {}): Promise<CategoryUsage[]> {
  const response = await http.get<{ statusCode: number; data: CategoryUsage[] }>('/categories/usage', {
    params: options.includeDisabled ? { includeDisabled: 'true' } : undefined,
  });
  return response.data.data;
}

/** Rename the display label of a category the user owns. PATCH /api/categories/:id */
export async function renameCategory(categoryId: number, label: string): Promise<Category> {
  const response = await http.patch<{ statusCode: number; data: Category }>(`/categories/${categoryId}`, { label });
  return response.data.data;
}

/** Re-enable a disabled category the user owns. PATCH /api/categories/:id/enable */
export async function enableCategory(categoryId: number): Promise<Category> {
  const response = await http.patch<{ statusCode: number; data: Category }>(`/categories/${categoryId}/enable`);
  return response.data.data;
}

/** Disable (not delete) a category the user owns. PATCH /api/categories/:id/disable */
export async function disableCategory(categoryId: number): Promise<Category> {
  const response = await http.patch<{ statusCode: number; data: Category }>(`/categories/${categoryId}/disable`);
  return response.data.data;
}
