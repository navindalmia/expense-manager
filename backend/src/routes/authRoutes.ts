/**
 * Authentication Routes
 * 
 * Routes for user signup, login, logout, and auth operations
 */

import { Router } from 'express';
import * as authController from '../controllers/authController';
import { clientIpDiagnostics } from '../middlewares/clientIpDiagnostics';
import { authenticate } from '../middlewares/activeAccountMiddleware';
import {
  rateLimitLogin,
  rateLimitSignup,
  rateLimitVerifyEmail,
  rateLimitResendVerification,
  rateLimitResendVerificationByIp,
} from '../middlewares/rateLimitMiddleware';

const router = Router();

/**
 * User signup / registration
 * POST /api/auth/signup
 * Body: { email, password, name }
 */
router.post('/signup', clientIpDiagnostics, rateLimitSignup, authController.signup);

/**
 * User login with email and password
 * POST /api/auth/login
 * Body: { email, password }
 */
router.post('/login', clientIpDiagnostics, rateLimitLogin, authController.login);

/**
 * Get current authenticated user
 * GET /api/auth/me
 * Protected: Requires valid JWT token
 */
router.get('/me', authenticate, authController.getCurrentUser);

/**
 * User logout
 * POST /api/auth/logout
 * Protected: Requires valid JWT token
 */
// principles-exempt: P5-route-validation logout takes no request body (pre-existing; surfaced when this file was edited)
router.post('/logout', authenticate, authController.logout);

/**
 * Verify email with token
 * POST /api/auth/verify-email
 * Public: No authentication required
 * Body: { token }
 */
router.post('/verify-email', rateLimitVerifyEmail, authController.verifyEmail);

/**
 * Resend verification email
 * POST /api/auth/resend-verification
 * Public: No authentication required (generic response)
 * Body: { email }
 */
router.post('/resend-verification', rateLimitResendVerificationByIp, rateLimitResendVerification, authController.resendVerificationEmail);

export default router;
