
import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors/AppError";
import i18next from "../utils/i18n";
import { NO_EMOJI_KEY } from "../schemas/nameRules";

/** Whole minutes to wait, when the error carries them (drives the plural-aware "try again in N minutes"). */
function retryAfterMinutes(details: unknown): number | undefined {
  const minutes = (details as { retryAfterMinutes?: unknown } | null | undefined)?.retryAfterMinutes;
  return typeof minutes === 'number' ? minutes : undefined;
}

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  console.error("Error caught:", err);

  const lang = (req as any).language || "en";

  let message = err.message;

  // Translate known keys (e.g., "EXPENSE.SPLIT_SUM_MISMATCH")
  if (typeof message === "string" && message.includes(".")) {
    const translation = i18next.t(message, { lng: lang });
    if (translation !== message) message = translation;
  }
  console.error("Error message before translation:", err.message);
  console.log("Current language:", (req as any).language);
  console.log("Translation attempt:", i18next.t(err.message, { lng: (req as any).language }));
  // Handle known AppError
  if (err instanceof AppError) {
    const message = i18next.t(err.messageKey, { lng: lang, count: retryAfterMinutes(err.details) });

    return res.status(err.statusCode).json({
      error: message,
      code: err.code ?? null,
      details: err.details ?? null

    });
  }

  // Request validation failures are client errors, not server faults
  if (err instanceof ZodError) {
    const specific = err.issues.find((issue) => issue.message === NO_EMOJI_KEY);
    return res.status(400).json({
      error: i18next.t(specific ? NO_EMOJI_KEY : "VALIDATION.ERROR", { lng: lang }),
      code: "VALIDATION_ERROR",
      details: { fields: err.issues }
    });
  }

  // Handle generic errors
  res.status(500).json({
    error: i18next.t("GENERAL.INTERNAL_SERVER_ERROR", { lng: lang }),
    code: "INTERNAL_SERVER_ERROR",
    details: null
  });
}
