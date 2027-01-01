/**
 * Expense Service
 * 
 * Business logic for managing expenses within groups.
 * Handles creation, retrieval, deletion with validation.
 */

import prisma from "../lib/prisma";
import { SAFE_USER_SELECT } from "../lib/safeUserSelect";
import { SplitType, Prisma } from "@prisma/client";
import { cleanData } from "../utils/cleanData";
import { resolveSplit, ResolvedSplit, orderSplitByMemberId, SPLIT_MEMBER_ORDER } from "./expenseSplit";
import { AppError } from "../errors/AppError";
import { assertLabelVisible } from "./labelService";
import { assertThemeVisible } from "./themeService";
import { rankMatches } from "../lib/fuzzyMatch";
import { suggestCategoryCode } from "../lib/categoryKeywordDictionary";
import { assertGroupActive, assertGroupMember, assertExpenseAccess, expenseNotFound, isGroupMember, accessibleGroupWhere, assertCallerInGroup } from './groupGuards';
import { assertCategoryPickable, usableCategoryWhere, CATEGORY_PUBLIC_SELECT } from './categoryService';
import { logger } from '../utils/logger';
const SUGGESTION_LIMIT = 5;
// Most recent expenses scanned for autocomplete, to bound memory per keystroke
const SUGGESTION_CANDIDATE_CAP = 500;

/** Relations returned with a single expense, shared by create, read and update. */
const EXPENSE_DETAIL_INCLUDE = {
  currency: { select: { id: true, code: true, label: true } },
  paidBy: { select: SAFE_USER_SELECT },
  category: { select: CATEGORY_PUBLIC_SELECT },
  splitWith: { select: SAFE_USER_SELECT, orderBy: SPLIT_MEMBER_ORDER },
} satisfies Prisma.ExpenseInclude;

/** Narrowed category shape that may leave the server. */
interface CategoryPublic {
  id: number;
  code: string;
  label: string;
  isActive: boolean;
}

/**
 * Prefill payload returned alongside each suggested match -- deliberately
 * omits expenseDate (AE2): the frontend always defaults the date to today
 * rather than reusing a past expense's date.
 */
export interface SimilarExpenseMatch {
  expenseId: number;
  title: string;
  amount: number;
  /** Absent, with `category`, when the past expense's category has since been disabled. */
  categoryId?: number;
  category?: CategoryPublic;
  labelId?: number | null;
  themeId?: number | null;
  splitWithIds: number[];
}

/**
 * Get all expenses for a specific group with permission check
 * 
 * @param groupId - The group ID to fetch expenses for
 * @param userId - The current user ID (for authorization)
 * @throws AppError if user is not a member of the group
 * @returns Array of expenses with full relationships (currency, paidBy, category, splitWith)
 */
export async function getGroupExpenses(groupId: number, userId: number) {
  try {
    await assertCallerInGroup(userId, groupId);

    // Fetch expenses for this group only
    const expenses = await prisma.expense.findMany({
      where: {
        groupId,
        isSettled: false,
      },
      include: {
        currency: {
          select: { id: true, code: true, label: true },
        },
        paidBy: {
          select: SAFE_USER_SELECT,
        },
        category: { select: CATEGORY_PUBLIC_SELECT },
        splitWith: {
          select: SAFE_USER_SELECT,
          orderBy: SPLIT_MEMBER_ORDER,
        },
      },
      orderBy: { expenseDate: 'desc' },
    });
    return expenses;
  } catch (error) {
    if (error instanceof AppError) {
      throw error; // Re-throw AppError with proper context
    }
    throw new AppError('EXPENSE.FETCH_ERROR', 500, 'FETCH_ERROR', { error });
  }
}

type ExpenseWithRelations = Prisma.ExpenseGetPayload<{
  include: { paidBy: { select: typeof SAFE_USER_SELECT }; category: { select: typeof CATEGORY_PUBLIC_SELECT }; splitWith: { select: typeof SAFE_USER_SELECT } };
}>;

/**
 * Get all expenses the caller can access (DEPRECATED - kept for backward
 * compatibility). Scoped to active groups the user created or belongs to.
 * Expense.groupId is NOT NULL, so no group-less expense can exist or leak.
 */
export async function getAllExpenses(userId: number): Promise<ExpenseWithRelations[]> {
  return prisma.expense.findMany({
    where: { group: accessibleGroupWhere(userId) },
    include: {
      paidBy: { select: SAFE_USER_SELECT },
      category: { select: CATEGORY_PUBLIC_SELECT },
      splitWith: { select: SAFE_USER_SELECT, orderBy: SPLIT_MEMBER_ORDER },
    },
  });
}

export async function createExpense(data: {
  title: string;
  amount: number;
  currency?: string;
  groupId: number;
  paidById: number;
  requesterId?: number;
  categoryId: number;
  labelId?: number;
  themeId?: number;
  splitWithIds?: number[];
  splitType?: SplitType;
  splitAmount?: number[];
  splitPercentage?: number[];
  notes?: string;
  expenseDate: string;
  suggestedCategoryId?: number;
}) {
  const {
    title,
    amount,
    currency = 'GBP',
    groupId,
    paidById,
    requesterId = paidById,
    categoryId,
    labelId,
    themeId,
    splitWithIds: requestedSplitIds = [],
    splitType = SplitType.EQUAL,
    splitAmount: requestedAmounts = [],
    splitPercentage: requestedPercentages = [],
    notes,
    expenseDate,
    suggestedCategoryId,
  } = data;

  // Validation
  if (!title || title.trim().length === 0) {
    throw new Error('Expense title is required');
  }

  if (amount <= 0) {
    throw new Error('Expense amount must be greater than 0');
  }

  const { ids: splitWithIds, amounts: splitAmount, percentages: splitPercentage } = orderSplitByMemberId(
    requestedSplitIds,
    requestedAmounts,
    requestedPercentages
  );

  const resolvedSplit: ResolvedSplit | null =
    splitWithIds.length > 0
      ? resolveSplit({ splitType, amount, memberCount: splitWithIds.length, splitAmount, splitPercentage })
      : null;

  try {
    // Verify group exists
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: { members: { select: { id: true } } },
    });

    assertGroupActive(group, groupId);

    // Verify the requester (JWT user) belongs to the group; the payer may differ
    assertGroupMember(group, requesterId, groupId);

    // Verify paidById user is a member of the group
    if (!isGroupMember(group, paidById)) {
      throw new AppError(
        'EXPENSE.PAYER_NOT_MEMBER',
        403,
        'USER_NOT_GROUP_MEMBER',
        { groupId, paidById }
      );
    }

    // Verify every split participant is a member of this group -- e.g. U9's
    // title autocomplete can prefill splitWithIds from a match found in a
    // *different* group (findSimilarExpenses is deliberately global), so
    // this can't be trusted from the client alone.
    const groupMemberIds = new Set(group.members.map((m) => m.id));
    const invalidSplitMemberId = splitWithIds.find((id) => !groupMemberIds.has(id) && id !== group.createdById);
    if (invalidSplitMemberId !== undefined) {
      throw new AppError(
        'EXPENSE.SPLIT_MEMBER_NOT_IN_GROUP',
        403,
        'USER_NOT_GROUP_MEMBER',
        { groupId, invalidSplitMemberId }
      );
    }

    // Disabled or out-of-group categories are rejected (404, same as missing)
    await assertCategoryPickable(requesterId, groupId, categoryId);

    // Look up currency by code to get ID
    const currencyRecord = await prisma.currency.findUnique({
      where: { code: currency },
    });

    if (!currencyRecord) {
      throw new AppError(
        `Currency ${currency} not found`,
        404,
        'CURRENCY_NOT_FOUND',
        { currency }
      );
    }

    if (labelId !== undefined) {
      // Label/theme visibility is checked against the requesting user (JWT), not the payer
      await assertLabelVisible(requesterId, labelId, { requireActive: true });
    }

    if (themeId !== undefined) {
      await assertThemeVisible(requesterId, themeId, { requireActive: true });
    }

    // Build the expense data object
    const expenseData: Prisma.ExpenseCreateInput = {
      title,
      amount,
      currency: { connect: { id: currencyRecord.id } },
      group: { connect: { id: groupId } },
      paidBy: { connect: { id: paidById } },
      category: { connect: { id: categoryId } },
      ...(labelId !== undefined ? { label: { connect: { id: labelId } } } : {}),
      ...(themeId !== undefined ? { theme: { connect: { id: themeId } } } : {}),
      splitType,
      notes: notes || null,
      expenseDate: new Date(expenseDate),
    };

    // Add splitWith relationship only if there are split members
    if (resolvedSplit) {
      expenseData.splitWith = { connect: splitWithIds.map((id) => ({ id })) };
      expenseData.splitAmount = resolvedSplit.amounts;
      if (resolvedSplit.percentages) {
        expenseData.splitPercentage = resolvedSplit.percentages;
      }
    }

    const expense = await prisma.expense.create({
      data: expenseData,
      include: EXPENSE_DETAIL_INCLUDE,
    });

    // Best-effort audit write (KTD10) -- only when R8's suggestion flow
    // actually fired. Diagnostic/historical data, not a source of truth,
    // so a failure here must never fail expense creation itself.
    if (suggestedCategoryId !== undefined) {
      try {
        await prisma.categorySuggestionAudit.create({
          data: {
            expenseId: expense.id,
            suggestedCategoryId,
            acceptedCategoryId: categoryId,
            titleText: title,
          },
        });
      } catch (auditError) {
        logger.error('Failed to write category suggestion audit', auditError);
      }
    }

    return expense;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        throw new AppError(
          'GENERAL.RELATED_RECORD_NOT_FOUND',
          404,
          'RELATED_RECORD_NOT_FOUND',
          { error: error.message }
        );
      }
      throw new AppError(
        'GENERAL.DATABASE_ERROR',
        500,
        'DATABASE_ERROR',
        { error: error.message }
      );
    }
    throw new AppError(
      'EXPENSE.CREATE_ERROR',
      500,
      'CREATE_EXPENSE_ERROR',
      { error: error instanceof Error ? error.message : String(error) }
    );
  }
}

/**
 * Delete an expense with authorization check
 * 
 * @param expenseId - The expense ID to delete
 * @param userId - The current user ID (for authorization)
 * @throws AppError if expense not found or user is not a member of the group
 * @returns void
 */
export async function deleteExpense(expenseId: number, userId: number) {
  try {
    // Fetch expense to verify group membership
    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: {
          select: { id: true, isActive: true, members: { select: { id: true } }, createdById: true },
        },
      },
    });

    if (!expense) {
      throw expenseNotFound(expenseId);
    }

    // Access first: a non-member must get the same 404 even for a deleted group
    assertExpenseAccess(expense.group, userId, expenseId);

    assertGroupActive(expense.group, expense.group.id);

    // Delete the expense
    return prisma.expense.delete({ where: { id: expenseId } });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      'EXPENSE.DELETE_ERROR',
      500,
      'DELETE_ERROR',
      { expenseId, error }
    );
  }
}

/**
 * Get a single expense by ID with permission check
 * 
 * @param expenseId - The expense ID to fetch
 * @param userId - The current user ID (for authorization)
 * @throws AppError if expense not found or user is not a member of the group
 * @returns Expense with full relationships
 */
export async function getExpenseById(expenseId: number, userId: number) {
  try {
    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: {
          select: { id: true, isActive: true, members: { select: { id: true } }, createdById: true },
        },
        ...EXPENSE_DETAIL_INCLUDE,
      },
    });

    if (!expense) {
      throw expenseNotFound(expenseId);
    }

    // Access first: a non-member must get the same 404 even for a deleted group
    assertExpenseAccess(expense.group, userId, expenseId);

    assertGroupActive(expense.group, expense.group.id);

    return expense;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('EXPENSE.FETCH_ONE_ERROR', 500, 'FETCH_ERROR', { error });
  }
}

/**
 * Update an existing expense with partial data
 * 
 * @param expenseId - The expense ID to update
 * @param userId - The current user ID (for authorization)
 * @param data - Partial expense data to update
 * @throws AppError if expense not found, user not authorized, or validation fails
 * @returns Updated expense with full relationships
 */
export async function updateExpense(
  expenseId: number,
  userId: number,
  data: {
    title?: string;
    amount?: number;
    categoryId?: number;
    labelId?: number | null;
    themeId?: number | null;
    paidById?: number;
    splitWithIds?: number[];
    splitType?: SplitType;
    splitAmount?: number[];
    splitPercentage?: number[];
    notes?: string;
    expenseDate?: string;
  }
) {
  try {
    // Fetch existing expense with full relationships for authorization and split handling
    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: {
          select: { id: true, isActive: true, members: { select: { id: true } }, createdById: true },
        },
        splitWith: { select: { id: true }, orderBy: SPLIT_MEMBER_ORDER },
      },
    });

    if (!expense) {
      throw expenseNotFound(expenseId);
    }

    // Access first: a non-member must get the same 404 even for a deleted group
    assertExpenseAccess(expense.group, userId, expenseId);

    assertGroupActive(expense.group, expense.group.id);

    const {
      title,
      amount,
      categoryId,
      labelId,
      themeId,
      paidById,
      splitWithIds: requestedSplitIds,
      splitType = expense.splitType,
      splitAmount: requestedAmounts,
      splitPercentage: requestedPercentages,
      notes,
      expenseDate,
    } = data;

    // Validation
    if (title !== undefined && (!title || title.trim().length === 0)) {
      throw new AppError('EXPENSE.TITLE_REQUIRED', 400, 'INVALID_TITLE');
    }

    if (amount !== undefined && amount <= 0) {
      throw new AppError('EXPENSE.AMOUNT_NOT_POSITIVE', 400, 'INVALID_AMOUNT');
    }

    const finalAmount = amount ?? expense.amount;

    // Without new ids, client arrays already follow the order the expense was read in
    const ordered = requestedSplitIds
      ? orderSplitByMemberId(requestedSplitIds, requestedAmounts, requestedPercentages)
      : undefined;
    const splitWithIds = ordered?.ids;
    const splitAmount = ordered ? ordered.amounts : requestedAmounts;
    const splitPercentage = ordered ? ordered.percentages : requestedPercentages;

    // Categories can be another member's or since disabled: the edit form resubmits
    // the existing one on every save, so only a changed category is validated.
    if (categoryId !== undefined && categoryId !== expense.categoryId) {
      await assertCategoryPickable(userId, expense.group.id, categoryId);
    }

    // Newly-added split participants must belong to the group; members already
    // on the expense (e.g. someone since removed) must not block unrelated edits
    if (splitWithIds !== undefined) {
      const existingSplitIds = new Set(expense.splitWith.map((u) => u.id));
      const invalid = splitWithIds.find((id) => !existingSplitIds.has(id) && !isGroupMember(expense.group, id));
      if (invalid !== undefined) {
        throw new AppError('EXPENSE.SPLIT_MEMBER_NOT_IN_GROUP', 403, 'USER_NOT_GROUP_MEMBER', {
          groupId: expense.group.id,
          invalidSplitMemberId: invalid,
        });
      }
    }

    // Validate paidBy if provided
    if (paidById !== undefined) {
      if (!isGroupMember(expense.group, paidById)) {
        throw new AppError(
          'EXPENSE.PAYER_NOT_MEMBER',
          403,
          'USER_NOT_GROUP_MEMBER',
          { groupId: expense.group.id, paidById }
        );
      }
    }

    // Recalculate the split from the *effective* configuration (existing or
    // newly-provided) on every update, not just when splitWithIds/amount are
    // explicitly passed. Recomputation is idempotent when nothing split-
    // related actually changed, and doing it unconditionally avoids the
    // previous bug where e.g. an amount-only edit recalculated
    // finalSplitAmounts correctly but never got persisted (see below) because
    // the write-back was gated on splitWithIds alone.
    const finalSplitIds = splitWithIds ?? expense.splitWith.map((u) => u.id);
    const resolvedSplit: ResolvedSplit | null =
      finalSplitIds.length > 0
        ? resolveSplit({
            splitType: splitType ?? expense.splitType,
            amount: finalAmount,
            memberCount: finalSplitIds.length,
            splitAmount: splitAmount ?? expense.splitAmount,
            splitPercentage: splitPercentage ?? expense.splitPercentage,
          })
        : null;

    // Build update data
    const updateData: Prisma.ExpenseUpdateInput = {};

    if (title !== undefined) updateData.title = title;
    if (amount !== undefined) updateData.amount = amount;
    if (categoryId !== undefined) updateData.category = { connect: { id: categoryId } };
    if (labelId === null) {
      updateData.label = { disconnect: true };
    } else if (labelId !== undefined) {
      // Labels are per-user: the edit form resubmits the expense's existing
      // label on every save (possibly by a different group member or after it
      // was disabled), so only validate when the label actually changes.
      if (labelId !== expense.labelId) {
        await assertLabelVisible(userId, labelId, { requireActive: true });
      }
      updateData.label = { connect: { id: labelId } };
    }
    if (themeId === null) {
      updateData.theme = { disconnect: true };
    } else if (themeId !== undefined) {
      // Only validate when the theme changes (see label above).
      if (themeId !== expense.themeId) {
        await assertThemeVisible(userId, themeId, { requireActive: true });
      }
      updateData.theme = { connect: { id: themeId } };
    }
    if (paidById !== undefined) updateData.paidBy = { connect: { id: paidById } };
    if (notes !== undefined) updateData.notes = notes || null;
    if (expenseDate !== undefined) updateData.expenseDate = new Date(expenseDate);
    if (splitType !== undefined) updateData.splitType = splitType;

    // Handle split changes
    if (splitWithIds !== undefined) {
      updateData.splitWith = { set: splitWithIds.map((id) => ({ id })) };
    }

    if (resolvedSplit) {
      // Persist whenever the split was (re)computed above - covers
      // amount-only, splitType-only, splitAmount-only, and
      // splitPercentage-only edits, not just splitWithIds changes.
      updateData.splitAmount = resolvedSplit.amounts;
      if (resolvedSplit.percentages) {
        updateData.splitPercentage = resolvedSplit.percentages;
      }
    } else if (splitWithIds !== undefined) {
      // splitWithIds explicitly cleared to an empty split
      updateData.splitAmount = [];
      updateData.splitPercentage = [];
    }

    return prisma.expense.update({
      where: { id: expenseId },
      data: updateData,
      include: EXPENSE_DETAIL_INCLUDE,
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        throw new AppError(
          'GENERAL.RELATED_RECORD_NOT_FOUND',
          404,
          'RELATED_RECORD_NOT_FOUND',
          { error: error.message }
        );
      }
      throw new AppError(
        'GENERAL.DATABASE_ERROR',
        500,
        'DATABASE_ERROR',
        { error: error.message }
      );
    }
    throw new AppError(
      'EXPENSE.UPDATE_ERROR',
      500,
      'UPDATE_EXPENSE_ERROR',
      { error: error instanceof Error ? error.message : String(error) }
    );
  }
}

/**
 * Collapse expenses sharing the same title (case-insensitive, trimmed) to
 * the most recent one (latest expenseDate, ties broken by highest id), so
 * the suggestion list shows each distinct past title once (R8).
 */
function latestPerTitle<T extends { id: number; title: string; expenseDate: Date }>(expenses: T[]): T[] {
  const latest = new Map<string, T>();

  for (const expense of expenses) {
    const key = expense.title.trim().toLowerCase();
    const current = latest.get(key);
    const isNewer =
      !current ||
      expense.expenseDate.getTime() > current.expenseDate.getTime() ||
      (expense.expenseDate.getTime() === current.expenseDate.getTime() && expense.id > current.id);

    if (isNewer) {
      latest.set(key, expense);
    }
  }

  return Array.from(latest.values());
}

/**
 * Fuzzy-match a typed expense title against the user's own past expenses,
 * globally across all of that user's groups (R5, KTD4 -- not scoped to the
 * group/theme currently being edited).
 *
 * Authorization mirrors getLabelTotals's accessibleGroups pattern: a user
 * can only ever see expenses from groups they are a member of or created,
 * even when another group has a textually identical title.
 *
 * @param userId - The current user ID
 * @param titleQuery - The partial/full title text typed so far
 * @returns Up to SUGGESTION_LIMIT ranked matches with a date-free prefill payload
 */
export async function findSimilarExpenses(
  userId: number,
  titleQuery: string
): Promise<SimilarExpenseMatch[]> {
  try {
    const accessibleGroups = await prisma.group.findMany({
      where: { isActive: true, OR: [{ createdById: userId }, { members: { some: { id: userId } } }] },
      select: { id: true },
    });
    const accessibleGroupIds = accessibleGroups.map((g) => g.id);

    if (accessibleGroupIds.length === 0) {
      return [];
    }

    const candidates = await prisma.expense.findMany({
      where: { groupId: { in: accessibleGroupIds }, category: usableCategoryWhere(userId) },
      select: {
        id: true,
        title: true,
        amount: true,
        categoryId: true,
        category: { select: CATEGORY_PUBLIC_SELECT },
        labelId: true,
        themeId: true,
        expenseDate: true,
        splitWith: { select: { id: true }, orderBy: SPLIT_MEMBER_ORDER },
      },
      orderBy: [{ expenseDate: 'desc' }, { id: 'desc' }],
      take: SUGGESTION_CANDIDATE_CAP,
    });

    const ranked = rankMatches(
      titleQuery,
      latestPerTitle(candidates),
      (expense) => expense.title,
      SUGGESTION_LIMIT
    );

    return ranked.map(({ item }) => ({
      expenseId: item.id,
      title: item.title,
      amount: item.amount,
      ...(item.category.isActive ? { categoryId: item.categoryId, category: item.category } : {}),
      labelId: item.labelId,
      themeId: item.themeId,
      splitWithIds: item.splitWith.map((member: { id: number }) => member.id),
    }));
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      'EXPENSE.SUGGEST_FAILED',
      500,
      'SUGGEST_EXPENSES_ERROR',
      { error: error instanceof Error ? error.message : String(error) }
    );
  }
}

export interface CategorySuggestion {
  categoryId: number;
  code: string;
  source?: 'history' | 'keyword';
  category: CategoryPublic;
}

/**
 * Pick the category the user used most often among similar past expenses
 * (ties go to the best-ranked match, i.e. the earliest in `matches`), limited
 * to categories the user can currently select.
 */
async function suggestCategoryFromHistory(
  userId: number,
  matches: SimilarExpenseMatch[]
): Promise<CategorySuggestion | null> {
  const matchedIds = matches.flatMap((m) => (m.categoryId === undefined ? [] : [m.categoryId]));
  if (matchedIds.length === 0) {
    return null;
  }

  const selectable = await prisma.category.findMany({
    where: {
      id: { in: matchedIds },
      isActive: true,
      ...usableCategoryWhere(userId),
    },
    select: CATEGORY_PUBLIC_SELECT,
  });
  const selectableById = new Map(selectable.map((c) => [c.id, c]));

  const counts = new Map<number, number>();
  for (const id of matchedIds) {
    if (selectableById.has(id)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  let bestId: number | null = null;
  let bestCount = 0;
  for (const id of matchedIds) {
    const count = counts.get(id) ?? 0;
    if (count > bestCount) {
      bestId = id;
      bestCount = count;
    }
  }

  const best = bestId === null ? undefined : selectableById.get(bestId);
  return best ? { categoryId: best.id, code: best.code, source: 'history', category: best } : null;
}

/**
 * Resolve a category suggestion (history majority first, then keyword dictionary R8) into a category id
 * the given user can actually see (KTD7's userId-null-or-own visibility
 * model), falling back to null (caller then falls back to "Other" per
 * KTD8) when the dictionary has no match or the matched category code
 * isn't visible to this user.
 *
 * @param userId - The current user ID
 * @param matches - Similar past expenses already found for the title
 * @param titleQuery - The expense title text to run through the dictionary
 */
export async function suggestCategoryForTitle(
  userId: number,
  titleQuery: string,
  matches: SimilarExpenseMatch[] = []
): Promise<CategorySuggestion | null> {
  try {
    const fromHistory = await suggestCategoryFromHistory(userId, matches);
    if (fromHistory) {
      return fromHistory;
    }

    const code = suggestCategoryCode(titleQuery);
    if (!code) {
      return null;
    }

    const category = await prisma.category.findFirst({
      where: { code, isActive: true, OR: [{ userId: null }, { userId }] },
      select: CATEGORY_PUBLIC_SELECT,
    });

    return category ? { categoryId: category.id, code: category.code, source: 'keyword', category } : null;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      'EXPENSE.SUGGEST_CATEGORY_FAILED',
      500,
      'SUGGEST_CATEGORY_ERROR',
      { error: error instanceof Error ? error.message : String(error) }
    );
  }
}
