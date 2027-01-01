import { SplitType } from '@prisma/client';
import { AppError } from '../errors/AppError';
import { distributeAmountEvenly, distributeAmountByWeights, hasNonPositiveValue } from '../utils/splitCalculation';

/** Tolerance (in currency units / percentage points) for client-side rounding. */
const SPLIT_TOLERANCE = 0.01;

export interface SplitInput {
  splitType: SplitType;
  /** Total expense amount the split must account for. */
  amount: number;
  /** Number of members in the split (must be > 0). */
  memberCount: number;
  /** Explicit per-member amounts; only read for AMOUNT splits. */
  splitAmount: number[];
  /** Explicit per-member percentages; only read for PERCENTAGE splits. */
  splitPercentage: number[];
}

export interface ResolvedSplit {
  /** Per-member amounts to persist. */
  amounts: number[];
  /** Per-member percentages to persist; set only for PERCENTAGE splits. */
  percentages?: number[];
}

/** Order every read of Expense.splitWith must use: stored split arrays are paired with it by position. */
export const SPLIT_MEMBER_ORDER = { id: 'asc' } as const;

interface SplitArrays {
  splitWithIds?: number[];
  splitAmount?: number[];
  splitPercentage?: number[];
}

/**
 * Reorder client-supplied split arrays, together with their member ids, into
 * SPLIT_MEMBER_ORDER. Clients send members in selection order. Without ids the
 * input is unchanged, as is an array whose length differs from the ids
 * (resolveSplit rejects it). Throws AppError 400 for a duplicate member id.
 */
export function orderSplitByMemberId<T extends SplitArrays>(data: T): T {
  const ids = data.splitWithIds;
  if (!ids) return data;
  assertUniqueSplitMembers(ids);

  const order = ids.map((_, index) => index).sort((a, b) => ids[a]! - ids[b]!);
  const reorder = (values: number[]): number[] =>
    values.length === ids.length ? order.map((index) => values[index]!) : values;

  return {
    ...data,
    splitWithIds: reorder(ids),
    ...(data.splitAmount ? { splitAmount: reorder(data.splitAmount) } : {}),
    ...(data.splitPercentage ? { splitPercentage: reorder(data.splitPercentage) } : {}),
  };
}

/** Each member may appear in a split only once. */
function assertUniqueSplitMembers(ids: number[]): void {
  if (new Set(ids).size !== ids.length) {
    throw new AppError('EXPENSE.SPLIT_MEMBER_DUPLICATE', 400, 'EXPENSE_SPLIT_INVALID');
  }
}

/** Unequal splits need exactly one value per member, as they are paired by position. */
function assertOneValuePerMember(values: number[], memberCount: number): void {
  if (values.length !== memberCount) {
    throw new AppError('EXPENSE.SPLIT_COUNT_MISMATCH', 400, 'EXPENSE_SPLIT_INVALID');
  }
}

/**
 * Single definition of split validation + calculation, shared by
 * createExpense and updateExpense. Throws AppError 400 (EXPENSE_SPLIT_INVALID /
 * EXPENSE_PERCENT_INVALID) for non-positive entries, sums that do not match, or
 * a value count that differs from the member count.
 */
export function resolveSplit(input: SplitInput): ResolvedSplit {
  const { splitType, amount, memberCount, splitAmount, splitPercentage } = input;

  switch (splitType) {
    case SplitType.EQUAL:
      // Payer is optional in the split - divide by the actual member count only
      return { amounts: distributeAmountEvenly(amount, memberCount) };

    case SplitType.AMOUNT: {
      if (hasNonPositiveValue(splitAmount)) {
        throw new AppError('EXPENSE.SPLIT_AMOUNT_INVALID', 400, 'EXPENSE_SPLIT_INVALID');
      }
      const sum = splitAmount.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - amount) > SPLIT_TOLERANCE) {
        throw new AppError('EXPENSE.SPLIT_SUM_MISMATCH', 400, 'EXPENSE_SPLIT_INVALID');
      }
      assertOneValuePerMember(splitAmount, memberCount);
      return { amounts: splitAmount };
    }

    case SplitType.PERCENTAGE: {
      if (hasNonPositiveValue(splitPercentage)) {
        throw new AppError('EXPENSE.SPLIT_PERCENTAGE_INVALID', 400, 'EXPENSE_PERCENT_INVALID');
      }
      const sum = splitPercentage.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > SPLIT_TOLERANCE) {
        throw new AppError('EXPENSE.SPLIT_PERCENTAGE_INVALID', 400, 'EXPENSE_PERCENT_INVALID');
      }
      assertOneValuePerMember(splitPercentage, memberCount);
      return { amounts: distributeAmountByWeights(amount, splitPercentage), percentages: splitPercentage };
    }
  }
}
