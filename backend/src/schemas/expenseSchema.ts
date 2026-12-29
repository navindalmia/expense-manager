
import { z } from "zod";
import { SplitType } from "@prisma/client";

export const createExpenseSchema = z.object({
  title: z.string().min(1, "Title is required"),
  amount: z.number().positive("Amount must be positive"),
  groupId: z.number().int().positive("Invalid group ID"),
  
  currency: z.string().min(1, "Currency code is required").optional().default('GBP'),
  splitType: z.enum(Object.values(SplitType) as [string, ...string[]]).default(SplitType.EQUAL),

  paidById: z.number().int().positive("Invalid payer ID"),
  categoryId: z.number().int().positive("Invalid category ID"),
  labelId: z.number().int().positive("Invalid label ID").optional(),
  themeId: z.number().int().positive("Invalid theme ID").optional(),
  splitWithIds: z.array(z.number().int().positive()).optional().default([]),
  splitAmount: z.array(z.number().positive()).optional().default([]),
  splitPercentage: z.array(z.number().positive()).optional().default([]),
  notes: z.string().optional(),
  expenseDate: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  suggestedCategoryId: z.number().int().positive("Invalid suggested category ID").optional(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

/**
 * Schema for updating expenses (partial updates - all fields optional)
 */
export const updateExpenseSchema = z.object({
  title: z.string().min(1, "Title is required").optional(),
  amount: z.number().positive("Amount must be positive").optional(),
  currency: z.string().min(1, "Currency code is required").optional(),
  splitType: z.enum(Object.values(SplitType) as [string, ...string[]]).optional(),
  paidById: z.number().int().positive("Invalid payer ID").optional(),
  categoryId: z.number().int().positive("Invalid category ID").optional(),
  labelId: z.number().int().positive("Invalid label ID").nullable().optional(),
  themeId: z.number().int().positive("Invalid theme ID").nullable().optional(),
  splitWithIds: z.array(z.number().int().positive()).optional(),
  splitAmount: z.array(z.number().positive()).optional(),
  splitPercentage: z.array(z.number().positive()).optional(),
  notes: z.string().optional(),
  expenseDate: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }).optional(),
});

export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;

/**
 * Schema for the expense-title autocomplete search query param (U5, R5).
 */
export const suggestQuerySchema = z.object({
  title: z.string().min(1, "Title is required").max(200, "Title is too long"),
});

export type SuggestQueryInput = z.infer<typeof suggestQuerySchema>;
