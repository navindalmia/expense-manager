/**
 * Group Service
 * 
 * Business logic for managing expense groups.
 * Handles group creation, retrieval, member management, and validation.
 */

import { SPLIT_MEMBER_ORDER } from './expenseSplit';
import prisma from '../lib/prisma';
import { SAFE_USER_SELECT } from '../lib/safeUserSelect';
import { Prisma } from '@prisma/client';
import { AppError } from '../errors/AppError';
import { logger } from '../utils/logger';
import { assertThemeVisible } from './themeService';
import { distributeAmountEvenly, distributeAmountByWeights } from '../utils/splitCalculation';
import { assertGroupActive, assertGroupMember } from './groupGuards';

/**
 * Shared catch-block policy: rethrow an AppError untouched, otherwise throw a
 * fixed 500 AppError built from the fallback. Always throws.
 */
function rethrowOrWrapAsAppError(
  error: unknown,
  fallback: { messageKey: string; code: string; details?: unknown }
): never {
  if (error instanceof AppError) {
    throw error;
  }
  throw new AppError(fallback.messageKey, 500, fallback.code, fallback.details);
}

/**
 * Expense data from database with required fields for split calculations
 */
interface ExpenseWithSplit {
  amount: number;
  paidById: number;
  splitType: 'EQUAL' | 'AMOUNT' | 'PERCENTAGE';
  splitWith: { id: number }[];
  splitAmount?: number[] | null;
  splitPercentage?: number[] | null;
}

/**
 * Cent-exact share at a position: the same distribution createExpense stores,
 * so per-member shares always add back to the expense amount (no drifting
 * cents from dividing and rounding each share independently).
 */
function equalShareAt(amount: number, memberCount: number, index: number): number {
  return distributeAmountEvenly(amount, memberCount)[index] ?? 0;
}

function percentageShareAt(amount: number, percentages: number[], index: number): number {
  return distributeAmountByWeights(amount, percentages)[index] ?? 0;
}

/**
 * Calculate user's share of an expense based on split type and their role.
 * Single source of truth for share calculations; whole-cent shares come from
 * utils/splitCalculation, matching what createExpense/updateExpense persist.
 * Handles payer inclusion detection for accurate calculations.
 */
function calculateUserExpenseShare(exp: ExpenseWithSplit, userId: number): number {
  const userIndex = exp.splitWith?.findIndex((m) => m.id === userId) ?? -1;

  if (exp.paidById === userId) {
    if (exp.splitType === 'EQUAL' && exp.splitWith && exp.splitWith.length > 0) {
      // If the payer opted out of the split, their share is 0 - the others'
      // shares already sum to the full amount.
      return userIndex !== -1 ? equalShareAt(exp.amount, exp.splitWith.length, userIndex) : 0;
    }
    if (exp.splitType === 'PERCENTAGE' && exp.splitPercentage) {
      // Payer opted out of the percentage split entirely (not in splitWith):
      // their own share is 0 (issue #46 - never fall back to splitWith[0]'s).
      return userIndex !== -1 && exp.splitPercentage[userIndex]
        ? percentageShareAt(exp.amount, exp.splitPercentage, userIndex)
        : 0;
    }
    if (exp.splitType === 'AMOUNT' && exp.splitAmount) {
      // Amount split: total - sum of others' amounts
      return exp.amount - exp.splitAmount.reduce((a, b) => a + b, 0);
    }
    if (!exp.splitWith || exp.splitWith.length === 0) {
      // No split - user pays full amount
      return exp.amount;
    }
    return 0;
  }

  if (userIndex === -1) return 0;

  if (exp.splitType === 'EQUAL') {
    return equalShareAt(exp.amount, exp.splitWith.length, userIndex);
  }
  if (exp.splitType === 'PERCENTAGE' && exp.splitPercentage?.[userIndex]) {
    return percentageShareAt(exp.amount, exp.splitPercentage, userIndex);
  }
  if (exp.splitType === 'AMOUNT' && exp.splitAmount?.[userIndex]) {
    return exp.splitAmount[userIndex];
  }
  return 0;
}

/**
 * Create a new expense group
 * @param data Group creation data
 * @returns Created group with creator info
 */
export async function createGroup(data: {
  name: string;
  description?: string;
  createdById: number;
  currency?: string;
  themeId?: number;
}) {
  // Validate input
  if (!data.name || data.name.trim().length === 0) {
    throw new AppError('GROUP.NAME_REQUIRED', 400, 'GROUP_NAME_REQUIRED');
  }

  if (data.name.length > 100) {
    throw new AppError('GROUP.NAME_TOO_LONG', 400, 'GROUP_NAME_TOO_LONG');
  }

  try {
    // Look up currency by code to get ID
    const currencyCode = data.currency || 'GBP';
    const currencyRecord = await prisma.currency.findUnique({
      where: { code: currencyCode },
    });

    if (!currencyRecord) {
      throw new AppError('GROUP.CURRENCY_NOT_FOUND', 400, 'GROUP_CURRENCY_NOT_FOUND', { currencyCode });
    }

    if (data.themeId !== undefined) {
      await assertThemeVisible(data.createdById, data.themeId, { requireActive: true });
    }

    const group = await prisma.group.create({
      data: {
        name: data.name.trim(),
        description: data.description?.trim() || undefined,
        createdById: data.createdById,
        currencyId: currencyRecord.id,
        themeId: data.themeId,
        members: {
          connect: { id: data.createdById }, // Add creator as member
        },
      },
      include: {
        currency: {
          select: { id: true, code: true, label: true },
        },
        createdBy: {
          select: SAFE_USER_SELECT,
        },
        members: {
          select: SAFE_USER_SELECT,
        },
        theme: {
          select: { id: true, name: true },
        },
      },
    });

    return group;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      throw new AppError('GROUP.CREATION_FAILED', 500, 'GROUP_CREATION_FAILED', { prismaCode: error.code });
    }
    throw error;
  }
}

/**
 * Get all active groups for a user
 * @param userId User ID
 * @returns Array of groups
 */
export async function getUserGroups(userId: number) {
  try {
    const groups = await prisma.group.findMany({
      where: {
        AND: [
          { isActive: true },
          {
            OR: [
              { createdById: userId },
              { members: { some: { id: userId } } },
            ],
          },
        ],
      },
      include: {
        currency: {
          select: { id: true, code: true, label: true },
        },
        createdBy: {
          select: SAFE_USER_SELECT,
        },
        members: {
          select: SAFE_USER_SELECT,
        },
        theme: {
          select: { id: true, name: true },
        },
        expenses: {
          select: {
            amount: true,
            paidById: true,
            splitType: true,
            splitAmount: true,
            splitPercentage: true,
            splitWith: {
              select: { id: true },
              orderBy: SPLIT_MEMBER_ORDER,
            },
          },
        },
        _count: {
          select: { expenses: true, members: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Calculate total amount and user's personal split for each group
    return groups.map((group) => {
      const totalAmount = group.expenses.reduce((sum: number, exp: ExpenseWithSplit) => sum + exp.amount, 0);
      
      // Calculate user's personal split total using shared helper function
      const userPersonalTotal = group.expenses.reduce((sum: number, exp: ExpenseWithSplit) => {
        return sum + calculateUserExpenseShare(exp, userId);
      }, 0);
      
      return {
        ...group,
        totalAmount,
        userPersonalTotal,
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      logger.error('Database error fetching groups', error, { userId });
      throw new AppError('GROUP.FETCH_ERROR', 500, 'DB_ERROR');
    }
    if (error instanceof AppError) throw error;
    logger.error('Unexpected error fetching groups', error, { userId });
    throw new AppError('GROUP.FETCH_ERROR', 500, 'UNKNOWN_ERROR');
  }
}

/**
 * Get a single group by ID with validation
 * @param groupId Group ID
 * @param userId User ID (for permission check)
 * @returns Group details
 */
export async function getGroupById(groupId: number, userId: number) {
  try {
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        currency: {
          select: { id: true, code: true, label: true },
        },
        createdBy: {
          select: SAFE_USER_SELECT,
        },
        members: {
          select: SAFE_USER_SELECT,
        },
        theme: {
          select: { id: true, name: true },
        },
        expenses: {
          select: {
            id: true,
            title: true,
            amount: true,
            currency: true,
          },
          orderBy: { expenseDate: 'desc' },
        },
      },
    });

    assertGroupActive(group, groupId);

    assertGroupMember(group, userId, groupId);

    return group;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      logger.error('Database error fetching group', error, { groupId, userId });
      throw new AppError('GROUP.LOOKUP_NOT_FOUND', 404, 'GROUP_NOT_FOUND');
    }
    if (error instanceof AppError) throw error;
    logger.error('Unexpected error fetching group', error, { groupId, userId });
    throw error;
  }
}

/**
 * Add member to group by email
 * @param groupId Group ID  
 * @param email Email of user to add
 * @param requestorId User making the request
 * @returns Updated group with members
 */
export async function addMemberByEmail(
  groupId: number,
  email: string,
  requestorId: number
) {
  try {
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          select: SAFE_USER_SELECT,
        },
      },
    });

    assertGroupActive(group, groupId);

    // Only creator can add members
    if (group.createdById !== requestorId) {
      throw new AppError(
        'GROUP.ADD_MEMBER_UNAUTHORIZED',
        403,
        'GROUP_UNAUTHORIZED',
        { groupId, requestorId }
      );
    }

    // Find user by email, OR create placeholder if doesn't exist
    let user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, name: true },
    });

    // If user doesn't exist, create placeholder (email-based, no password yet)
    if (!user) {
      const emailPrefix = email.toLowerCase().split('@')[0] || 'member';
      user = await prisma.user.create({
        data: {
          name: emailPrefix, // Use email prefix as default name
          email: email.toLowerCase(),
          // password stays null until they signup - auth middleware MUST validate this
        },
        select: { id: true, email: true, name: true },
      });
      logger.info('Created placeholder user from group invite', { email: user.email, userId: user.id });
    }

    // Check if already a member
    const isMember = group.members?.some((m) => m.id === user.id);
    if (isMember) {
      throw new AppError(
        'GROUP.ALREADY_MEMBER',
        400,
        'ALREADY_MEMBER',
        { userId: user.id, groupId }
      );
    }

    // Add user to group
    const updated = await prisma.group.update({
      where: { id: groupId },
      data: {
        members: {
          connect: { id: user.id },
        },
      },
      include: {
        members: {
          select: SAFE_USER_SELECT,
        },
      },
    });

    return { ...updated, addedMember: user };
  } catch (error) {
    return rethrowOrWrapAsAppError(error, {
      messageKey: 'Failed to add member to group',
      code: 'ADD_MEMBER_ERROR',
    });
  }
}

/**
 * Add member to group (by ID - for backward compatibility)
 * @param groupId Group ID
 * @param memberId User ID to add
 * @param requestorId User making the request
 * @returns Updated group
 */
export async function addMemberToGroup(
  groupId: number,
  memberName: string,
  memberEmail: string | undefined,
  requestorId: number
) {
  try {
    const group = await prisma.group.findUnique({ 
      where: { id: groupId },
      include: {
        members: {
          select: SAFE_USER_SELECT,
        },
      },
    });

    assertGroupActive(group, groupId);

    // Only creator can add members. Compared unconditionally so a missing
    // requestor is denied (fail closed), never treated as "no check needed".
    if (group.createdById !== requestorId) {
      throw new AppError(
        'GROUP.ADD_MEMBER_UNAUTHORIZED',
        403,
        'GROUP_UNAUTHORIZED',
        { groupId, requestorId }
      );
    }

    // Smart user lookup/creation logic:
    // 1. If email provided: find existing user with that email OR create placeholder
    // 2. If no email: create user with just name (no email, no password)
    let user;

    if (memberEmail) {
      // Try to find existing user with this email
      user = await prisma.user.findUnique({
        where: { email: memberEmail },
        select: { id: true, email: true, name: true },
      });

      // If doesn't exist, create placeholder user with name + email (password is null)
      if (!user) {
        user = await prisma.user.create({
          data: {
            name: memberName,
            email: memberEmail,
            // password stays null until they signup
          },
          select: { id: true, email: true, name: true },
        });
      }
    } else {
      // No email provided: create user with just name
      user = await prisma.user.create({
        data: {
          name: memberName,
          // email is null, password is null
        },
        select: { id: true, email: true, name: true },
      });
    }

    // Check if already a member
    const isMember = group.members?.some((m) => m.id === user.id);
    if (isMember) {
      throw new AppError(
        'GROUP.ALREADY_MEMBER',
        400,
        'ALREADY_MEMBER',
        { userId: user.id, groupId }
      );
    }

    // Add user to group
    try {
      const updated = await prisma.group.update({
        where: { id: groupId },
        data: {
          members: {
            connect: { id: user.id },
          },
        },
        include: {
          currency: {
            select: { id: true, code: true, label: true },
          },
          members: {
            select: SAFE_USER_SELECT,
          },
          createdBy: {
            select: SAFE_USER_SELECT,
          },
        },
      });

      return { ...updated, addedMember: user };
    } catch (error) {
      // Handle unique constraint if this somehow wasn't caught by earlier check
      // (defensive programming for race conditions)
      if ((error as { code?: unknown }).code === 'P2025') {
        throw new AppError(
          'GROUP.ALREADY_MEMBER',
          400,
          'ALREADY_MEMBER',
          { userId: user.id, groupId }
        );
      }
      throw error;
    }
  } catch (error) {
    throw error;
  }
}

/**
 * Mark every expense the member paid in the group as settled, so removing
 * them cannot leave orphaned expenses breaking settlement calculations.
 * Runs on the caller's transaction client. Returns how many were settled.
 */
async function settleMemberExpenses(
  tx: Prisma.TransactionClient,
  groupId: number,
  memberId: number
): Promise<number> {
  const memberExpenses = await tx.expense.findMany({
    where: { groupId, paidById: memberId },
    select: { id: true },
  });

  if (memberExpenses.length === 0) {
    return 0;
  }

  await tx.expense.updateMany({
    where: { id: { in: memberExpenses.map((e) => e.id) } },
    data: { isSettled: true },
  });
  return memberExpenses.length;
}

/**
 * Remove a member from a group
 * IMPORTANT: Handles data integrity - settles member's expenses before removal
 * @param groupId Group ID
 * @param memberId Member ID to remove
 * @param requestorId User making the request (must be group creator)
 * @returns Updated group
 */
export async function removeMemberFromGroup(
  groupId: number,
  memberId: number,
  requestorId: number
) {
  try {
    logger.info('Removing member from group', { groupId, memberId, requestorId });

    // Verify group exists
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: { members: { select: { id: true } } },
    });

    assertGroupActive(group, groupId);

    // Only creator can remove members
    if (group.createdById !== requestorId) {
      throw new AppError(
        'GROUP.UNAUTHORIZED_REMOVE',
        403,
        'UNAUTHORIZED',
        { groupId, memberId, requestorId }
      );
    }

    // CRITICAL: Prevent creator from removing themselves
    if (memberId === requestorId) {
      throw new AppError(
        'CREATOR.CANNOT_REMOVE_SELF',
        400,
        'CANNOT_REMOVE_SELF',
        { groupId, memberId }
      );
    }

    // Verify member exists in group
    if (!group.members.some(m => m.id === memberId)) {
      throw new AppError(
        'MEMBER.NOT_FOUND',
        404,
        'MEMBER_NOT_FOUND',
        { groupId, memberId }
      );
    }

    // Settle the member's expenses and disconnect them atomically: a failure
    // in either step must not leave settled expenses with a still-active member
    // (or the reverse).
    const updated = await prisma.$transaction(async (tx) => {
      const settledCount = await settleMemberExpenses(tx, groupId, memberId);
      if (settledCount > 0) {
        logger.info('Settled member expenses on removal', { groupId, memberId, expenseCount: settledCount });
      }

      return tx.group.update({
        where: { id: groupId },
        data: { members: { disconnect: { id: memberId } } },
        include: {
          currency: {
            select: { id: true, code: true, label: true },
          },
          members: {
            select: SAFE_USER_SELECT,
          },
          createdBy: {
            select: SAFE_USER_SELECT,
          },
        },
      });
    });

    logger.info('Member successfully removed from group', {
      groupId,
      memberId,
      requestorId,
      remainingMembers: updated.members.length,
    });

    return updated;
  } catch (error) {
    if (!(error instanceof AppError)) {
      logger.error('Error removing member from group', error, {
        groupId,
        memberId,
        requestorId,
      });
    }
    return rethrowOrWrapAsAppError(error, {
      messageKey: 'GROUP.MEMBER_REMOVAL_FAILED',
      code: 'MEMBER_REMOVAL_ERROR',
      details: { error },
    });
  }
}

/**
 * Update/edit a group
 * @param groupId Group ID
 * @param requestorId User making the request
 * @param data Update data (name, description, currency)
 * @returns Updated group
 */
export async function updateGroup(
  groupId: number,
  requestorId: number,
  data: Partial<{ name: string; description: string; currency: string; themeId: number }>
) {
  try {
    const group = await prisma.group.findUnique({ where: { id: groupId } });

    assertGroupActive(group, groupId);

    // Only creator can edit group
    if (group.createdById !== requestorId) {
      throw new AppError(
        'GROUP.EDIT_UNAUTHORIZED',
        403,
        'GROUP_UNAUTHORIZED',
        { groupId, requestorId }
      );
    }

    // Validate update data
    if (data.name !== undefined && data.name.trim().length === 0) {
      throw new AppError('GROUP.NAME_EMPTY', 400, 'INVALID_NAME');
    }

    if (data.name && data.name.length > 100) {
      throw new AppError('GROUP.NAME_LENGTH', 400, 'NAME_TOO_LONG');
    }

    if (data.description && data.description.length > 500) {
      throw new AppError('GROUP.DESCRIPTION_LENGTH', 400, 'DESCRIPTION_TOO_LONG');
    }

    // Build update object only with provided fields
    const updateData: Prisma.GroupUncheckedUpdateInput = {};

    if (data.name !== undefined && data.name !== null) {
      updateData.name = data.name.trim();
    }

    if (data.description !== undefined && data.description !== null) {
      updateData.description = data.description.trim() || null; // Allow clearing description
    }

    if (data.currency !== undefined && data.currency !== null) {
      // Look up currency by code to get ID
      const currencyRecord = await prisma.currency.findUnique({
        where: { code: data.currency },
      });
      if (!currencyRecord) {
        throw new AppError(`Currency ${data.currency} not found`, 400, 'CURRENCY_NOT_FOUND');
      }
      updateData.currencyId = currencyRecord.id;
    }

    if (data.themeId !== undefined) {
      if (data.themeId !== group.themeId) {
        await assertThemeVisible(requestorId, data.themeId, { requireActive: true });
      }
      updateData.themeId = data.themeId;
    }

    // If no fields to update, fetch and return group with all relationships
    if (Object.keys(updateData).length === 0) {
      return (await prisma.group.findUnique({
        where: { id: groupId },
        include: {
          currency: {
            select: { id: true, code: true, label: true },
          },
          createdBy: {
            select: SAFE_USER_SELECT,
          },
          members: {
            select: SAFE_USER_SELECT,
          },
          theme: {
            select: { id: true, name: true },
          },
          _count: {
            select: {
              expenses: true,
              members: true,
            },
          },
        },
      }))!; // the group was loaded and checked above
    }

    const updated = await prisma.group.update({
      where: { id: groupId },
      data: updateData,
      include: {
        currency: {
          select: { id: true, code: true, label: true },
        },
        createdBy: {
          select: SAFE_USER_SELECT,
        },
        members: {
          select: SAFE_USER_SELECT,
        },
        theme: {
          select: { id: true, name: true },
        },
        _count: {
          select: { expenses: true, members: true },
        },
      },
    });

    return updated;
  } catch (error) {
    return rethrowOrWrapAsAppError(error, {
      messageKey: 'Failed to update group',
      code: 'UPDATE_GROUP_ERROR',
    });
  }
}

/**
 * Delete/deactivate a group (soft delete)
 * @param groupId Group ID
 * @param requestorId User making the request
 * @returns Updated group
 */
export async function deactivateGroup(
  groupId: number,
  requestorId: number
) {
  try {
    const group = await prisma.group.findUnique({ where: { id: groupId } });

    assertGroupActive(group, groupId);

    // Only creator can delete
    if (group.createdById !== requestorId) {
      throw new AppError(
        'GROUP.DELETE_UNAUTHORIZED',
        403,
        'GROUP_UNAUTHORIZED',
        { groupId, requestorId }
      );
    }

    const updated = await prisma.group.update({
      where: { id: groupId },
      data: { isActive: false },
    });

    return updated;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('GROUP.DELETE_FAILED', 500, 'DELETE_GROUP_ERROR');
  }
}

/**
 * Get group statistics for dashboard
 * @param groupId Group ID
 * @param userId User ID (for permission check)
 * @returns Group stats (total expenses, by member, etc.)
 */
export async function getGroupStats(groupId: number, userId: number) {
  try {
    // Verify user is member or creator
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: { members: { select: { id: true } } },
    });

    assertGroupActive(group, groupId);

    assertGroupMember(group, userId, groupId);

    const expenses = await prisma.expense.findMany({
      where: { groupId, isSettled: false },
      include: {
        paidBy: { select: { id: true, name: true } },
      },
    });

    const totalAmount = expenses.reduce(
      (sum, exp) => sum + exp.amount,
      0
    );

    // Group by payer
    const byPayer: Record<number, { name: string; amount: number }> = {};
    expenses.forEach((exp) => {
      if (!byPayer[exp.paidById]) {
        byPayer[exp.paidById] = { name: exp.paidBy.name, amount: 0 };
      }
      byPayer[exp.paidById]!.amount += exp.amount;
    });

    return {
      totalExpenses: expenses.length,
      totalAmount,
      byPayer,
      currency: expenses.length > 0 ? (expenses[0] as any).currency : 'GBP',
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('GENERAL.INTERNAL_SERVER_ERROR', 500, 'INTERNAL_SERVER_ERROR');
  }
}
