import { Request, Response, NextFunction, RequestHandler } from 'express';
import prisma from '../lib/prisma';
import { AppError } from '../errors/AppError';
import { authMiddleware } from './authMiddleware';

/**
 * Accept a signed-in request only while its account exists and is active, the
 * same rule login applies. A failed lookup goes to the error handler, so the
 * request never proceeds unchecked.
 */
export async function requireActiveAccount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const account = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { isActive: true },
    });
    if (!account?.isActive) {
      next(new AppError('AUTH.ACCOUNT_INACTIVE', 401, 'ACCOUNT_INACTIVE'));
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

/** Every protected route uses this: valid token, then active account. */
export const authenticate: RequestHandler[] = [authMiddleware, requireActiveAccount];
