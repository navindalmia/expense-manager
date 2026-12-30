// src/routes/expenseRoutes.ts
import { Router } from "express";
import * as expenseController from "../controllers/expenseController";
import { authenticate } from "../middlewares/activeAccountMiddleware";

const router = Router();

/**
 * Expense Management Routes
 * All routes are protected with JWT authentication
 */
router.get("/", authenticate, expenseController.getExpenses);
router.get("/suggest", authenticate, expenseController.suggestExpenses);
router.get("/group/:groupId", authenticate, expenseController.getGroupExpenses);
router.get("/:id", authenticate, expenseController.getExpenseById);
router.post("/", authenticate, expenseController.createExpense);
router.patch("/:id", authenticate, expenseController.updateExpense);
router.delete("/:id", authenticate, expenseController.deleteExpense);

export default router;

