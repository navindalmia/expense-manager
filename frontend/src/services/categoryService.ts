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
