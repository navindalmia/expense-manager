/**
 * Theme Routes
 *
 * All routes protected with JWT authentication (mirrors
 * groupRoutes.ts/expenseRoutes.ts) -- every operation needs req.user.id
 * for the ownership model (KTD7).
 */

import { Router } from 'express';
import * as themeController from '../controllers/themeController';
import { authenticate } from '../middlewares/activeAccountMiddleware';

const router = Router();

router.get('/', authenticate, themeController.getThemes);
router.get('/usage', authenticate, themeController.getThemeUsage);
router.post('/', authenticate, themeController.createTheme);
router.patch('/:id', authenticate, themeController.renameTheme);
// principles-exempt: P5-route-validation no request body
router.patch('/:id/disable', authenticate, themeController.disableTheme);
router.patch('/:id/enable', authenticate, themeController.enableTheme);

export default router;
