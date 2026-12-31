/**
 * Category Service
 *
 * Business logic for the extensible Category system (intelligence-layer
 * plan U2): the 7 seeded categories remain global (userId = null), and
 * users can add their own custom categories on top. See
 * docs/plans/2026-08-31-001-feat-intelligence-layer-themes-labels-autocomplete-plan.md
 * KTD7 for the ownership model this mirrors across Theme/Label too.
 */

import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { AppError } from '../errors/AppError';
import { findOrReactivate } from '../lib/masterDataLookup';
import { normalizeName, stripInvisibleForStorage } from '../lib/normalizeName';
import { accessibleGroupWhere, assertCallerInGroup } from './groupGuards';

/** Fields of a category row that may leave the server (never another member's userId, KTD4). */
export const CATEGORY_PUBLIC_SELECT = { id: true, code: true, label: true, isActive: true } as const;

const CATEGORY_ROW_SELECT = { ...CATEGORY_PUBLIC_SELECT, userId: true } as const;

export const CODE_COLLISION_RETRIES = 3;

interface CategoryRow {
  id: number;
  code: string;
  label: string;
  isActive: boolean;
  userId: number | null;
}

interface CategoryDto {
  id: number;
  code: string;
  label: string;
  isActive: boolean;
  isBuiltIn: boolean;
  isOwn: boolean;
}

interface CategoryUsageDto extends CategoryDto {
  groupCount: number;
  expenseCount: number;
}

interface CreateCategoryResult {
  category: CategoryDto;
  /** True only when a new row was inserted (not matched or reactivated). */
  created: boolean;
}

function toCategoryDto(row: CategoryRow, userId: number): CategoryDto {
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    isActive: row.isActive,
    isBuiltIn: row.userId === null,
    isOwn: row.userId === userId,
  };
}

/** Lower is better: own, then built-in, then another member's (R4). */
function precedence(row: CategoryRow, userId: number): number {
  if (row.userId === userId) return 0;
  return row.userId === null ? 1 : 2;
}

/**
 * Picker set (KTD1): active categories that are built-in, owned by the caller, or
 * (when a group is given) used by at least one expense in that group.
 */
function categoryPickerWhere(userId: number, groupId?: number): Prisma.CategoryWhereInput {
  const visible: Prisma.CategoryWhereInput[] = [{ userId: null }, { userId }];
  if (groupId !== undefined) {
    visible.push({ expenses: { some: { groupId } } });
  }
  return { isActive: true, OR: visible };
}

/** Best row per normalized name, by precedence; the lowest id breaks ties, as in findActiveVisibleByName. */
function dedupeByName(rows: CategoryRow[], userId: number): CategoryRow[] {
  const best = new Map<string, CategoryRow>();
  for (const row of rows) {
    const key = normalizeName(row.label);
    const current = best.get(key);
    const rank = current ? precedence(row, userId) - precedence(current, userId) : -1;
    if (!current || rank < 0 || (rank === 0 && row.id < current.id)) {
      best.set(key, row);
    }
  }
  const kept = new Set(best.values());
  return rows.filter((row) => kept.has(row));
}

/**
 * List the categories the caller may pick: built-ins, own, and (with groupId)
 * those used in that group, each normalized name once. Without a group every row
 * is returned: installed builds that send none resolve labels from this list.
 */
export async function listCategories(userId: number, groupId?: number): Promise<CategoryDto[]> {
  if (groupId !== undefined) {
    await assertCallerInGroup(userId, groupId);
  }

  const rows: CategoryRow[] = await prisma.category.findMany({
    where: categoryPickerWhere(userId, groupId),
    select: CATEGORY_ROW_SELECT,
    orderBy: [{ label: 'asc' }, { id: 'asc' }],
  });

  const visible = groupId === undefined ? rows : dedupeByName(rows, userId);
  return visible.map((row) => toCategoryDto(row, userId));
}

/**
 * Slugify a label into a unique category code, retrying with a numeric
 * suffix on collision (the `code` column is @unique).
 */
async function generateUniqueCode(label: string): Promise<string> {
  const base = `CUSTOM_${label
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')}`; // runs are already one '_' here

  let candidate = base;
  let suffix = 1;

  while (await prisma.category.findUnique({ where: { code: candidate } })) {
    suffix += 1;
    candidate = `${base}_${suffix}`;
  }

  return candidate;
}

function isCodeCollision(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** For create-by-name a built-in wins over everything, so its name never yields a user row. */
function createPrecedence(row: CategoryRow, userId: number): number {
  return row.userId === null ? -1 : precedence(row, userId);
}

/** Active visible row with this normalized name (built-in, then own, then another member's). */
async function findActiveVisibleByName(userId: number, groupId: number | undefined, key: string): Promise<CategoryRow | null> {
  const candidates: CategoryRow[] = await prisma.category.findMany({
    where: categoryPickerWhere(userId, groupId),
    select: CATEGORY_ROW_SELECT,
    orderBy: { id: 'asc' },
  });
  const found = candidates
    .filter((row) => normalizeName(row.label) === key)
    .sort((a, b) => createPrecedence(a, userId) - createPrecedence(b, userId));
  return found[0] ?? null;
}

/** The caller's own disabled row with this normalized name. */
async function findOwnDisabledByName(userId: number, key: string): Promise<CategoryRow | null> {
  const candidates: CategoryRow[] = await prisma.category.findMany({
    where: { userId, isActive: false },
    select: CATEGORY_ROW_SELECT,
    orderBy: { id: 'asc' },
  });
  return candidates.find((row) => normalizeName(row.label) === key) ?? null;
}

/**
 * Insert a new own category. When a concurrent create takes the code (P2002) the name
 * lookup is re-run first: if the winner has the same normalized name its row is
 * returned, otherwise the insert retries with a fresh code. Exhausted retries are a 409.
 */
async function insertCategory(
  userId: number,
  label: string,
  resolveExisting: () => Promise<CategoryRow | null>
): Promise<{ row: CategoryRow; created: boolean }> {
  for (let attempt = 1; attempt <= CODE_COLLISION_RETRIES; attempt += 1) {
    const code = await generateUniqueCode(label);
    // A same-name winner may have committed since the first lookup, before our code check:
    // without a P2002 the insert would succeed with a suffixed code and duplicate the name.
    const existing = await resolveExisting();
    if (existing) {
      return { row: existing, created: false };
    }
    try {
      const row = await prisma.category.create({
        data: { code, label, userId, isActive: true },
        select: CATEGORY_ROW_SELECT,
      });
      return { row, created: true };
    } catch (error) {
      if (!isCodeCollision(error)) {
        throw error;
      }
      const winner = await resolveExisting();
      if (winner) {
        return { row: winner, created: false };
      }
    }
  }
  throw new AppError('CATEGORY.CREATE_CONFLICT', 409, 'CATEGORY_CREATE_CONFLICT');
}

/**
 * Create a custom category, or return the existing one with the same normalized
 * name (built-in, own, or used in the caller's group). An own disabled match is
 * reactivated (R3). `created` is true only when a new row was inserted.
 */
export async function createCategory(userId: number, label: string, groupId?: number): Promise<CreateCategoryResult> {
  if (groupId !== undefined) {
    await assertCallerInGroup(userId, groupId);
  }

  const key = normalizeName(label);
  if (key === '') {
    throw new AppError('CATEGORY.LABEL_REQUIRED', 400, 'CATEGORY_LABEL_REQUIRED');
  }

  let created = false;
  const findActiveVisible = (): Promise<CategoryRow | null> => findActiveVisibleByName(userId, groupId, key);
  const row = await findOrReactivate<CategoryRow>({
    findActiveVisible,
    findOwnDisabled: () => findOwnDisabledByName(userId, key),
    reactivate: (id) =>
      prisma.category.update({ where: { id }, data: { isActive: true }, select: CATEGORY_ROW_SELECT }),
    create: async () => {
      const inserted = await insertCategory(userId, stripInvisibleForStorage(label).trim(), findActiveVisible);
      created = inserted.created;
      return inserted.row;
    },
  });

  return { category: toCategoryDto(row, userId), created };
}

/** Prisma where-fragment matching categories usable by the user (global or own). */
export function usableCategoryWhere(userId: number): { OR: { userId: number | null }[] } {
  return { OR: [{ userId: null }, { userId }] };
}

function categoryNotFound(categoryId: number): AppError {
  return new AppError('CATEGORY.NOT_FOUND', 404, 'CATEGORY_NOT_FOUND', { categoryId });
}

/**
 * Fail closed unless the category is active and in the caller's picker set for
 * the group (KTD5): built-in, own, or used by an expense in that group. Missing,
 * disabled and foreign-unused all give the same 404.
 */
export async function assertCategoryPickable(userId: number, groupId: number, categoryId: number): Promise<void> {
  const found = await prisma.category.findFirst({
    where: { id: categoryId, ...categoryPickerWhere(userId, groupId) },
    select: { id: true },
  });
  if (!found) {
    throw categoryNotFound(categoryId);
  }
}

/** The category, or 404 when missing and 403 unless the caller created it (built-ins have no creator). */
async function findOwnCategory(userId: number, categoryId: number): Promise<CategoryRow> {
  const category: CategoryRow | null = await prisma.category.findUnique({
    where: { id: categoryId },
    select: CATEGORY_ROW_SELECT,
  });

  if (!category) {
    throw categoryNotFound(categoryId);
  }

  if (category.userId !== userId) {
    throw new AppError('CATEGORY.NOT_OWNER', 403, 'CATEGORY_NOT_OWNER', { categoryId });
  }

  return category;
}

/**
 * 409 when another of the candidate rows has this normalized name (KTD8). Other
 * members' categories are never candidates.
 */
async function assertNameFree(
  categoryId: number,
  label: string,
  candidates: Prisma.CategoryWhereInput
): Promise<void> {
  const key = normalizeName(label);
  const rows: CategoryRow[] = await prisma.category.findMany({ where: candidates, select: CATEGORY_ROW_SELECT });
  if (rows.some((row) => row.id !== categoryId && normalizeName(row.label) === key)) {
    throw new AppError('CATEGORY.NAME_EXISTS', 409, 'CATEGORY_NAME_EXISTS', { categoryId });
  }
}

/** Rename the display label of an own category; `code` never changes (R8). */
export async function renameCategory(userId: number, categoryId: number, label: string): Promise<CategoryDto> {
  await findOwnCategory(userId, categoryId);
  const stored = stripInvisibleForStorage(label).trim();
  // Own disabled rows count too: re-enabling one later must not make a duplicate.
  await assertNameFree(categoryId, stored, usableCategoryWhere(userId));

  const updated: CategoryRow = await prisma.category.update({
    where: { id: categoryId },
    data: { label: stored },
    select: CATEGORY_ROW_SELECT,
  });
  return toCategoryDto(updated, userId);
}

/** Re-enable an own category. Idempotent when already active. */
export async function enableCategory(userId: number, categoryId: number): Promise<CategoryDto> {
  const category = await findOwnCategory(userId, categoryId);
  if (category.isActive) {
    return toCategoryDto(category, userId);
  }
  await assertNameFree(categoryId, category.label, { isActive: true, ...usableCategoryWhere(userId) });

  const updated: CategoryRow = await prisma.category.update({
    where: { id: categoryId },
    data: { isActive: true },
    select: CATEGORY_ROW_SELECT,
  });
  return toCategoryDto(updated, userId);
}

/**
 * Disable (not delete) a category. Only the owning user may disable
 * their own custom category -- system categories (userId null) are not
 * user-disableable in this plan (see Scope Boundaries).
 */
export async function disableCategory(userId: number, categoryId: number): Promise<CategoryDto> {
  const category = await findOwnCategory(userId, categoryId);

  if (!category.isActive) {
    throw new AppError('CATEGORY.ALREADY_DISABLED', 409, 'CATEGORY_ALREADY_DISABLED', { categoryId });
  }

  const updated: CategoryRow = await prisma.category.update({
    where: { id: categoryId },
    data: { isActive: false },
    select: CATEGORY_ROW_SELECT,
  });
  return toCategoryDto(updated, userId);
}

/**
 * Built-ins and own categories (disabled own ones only with `includeDisabled`),
 * each with how many of the caller's accessible groups and expenses use it (R10).
 */
export async function getCategoryUsage(userId: number, includeDisabled = false): Promise<CategoryUsageDto[]> {
  const rows: CategoryRow[] = await prisma.category.findMany({
    where: includeDisabled
      ? { OR: [{ userId: null, isActive: true }, { userId }] }
      : { isActive: true, ...usableCategoryWhere(userId) },
    select: CATEGORY_ROW_SELECT,
    orderBy: [{ label: 'asc' }, { id: 'asc' }],
  });

  const groups = await prisma.group.findMany({ where: accessibleGroupWhere(userId), select: { id: true } });

  // One row per (category, group) pair, so it yields both counts.
  const counts = await prisma.expense.groupBy({
    by: ['categoryId', 'groupId'],
    where: { categoryId: { in: rows.map((r) => r.id) }, groupId: { in: groups.map((g) => g.id) } },
    _count: { _all: true },
  });

  return rows.map((row) => {
    const own = counts.filter((c) => c.categoryId === row.id);
    return {
      ...toCategoryDto(row, userId),
      groupCount: own.length,
      expenseCount: own.reduce((sum, c) => sum + c._count._all, 0),
    };
  });
}
