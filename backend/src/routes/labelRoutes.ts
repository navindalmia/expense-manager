/**
 * Label Routes
 *
 * All routes protected with JWT authentication (mirrors
 * groupRoutes.ts/expenseRoutes.ts) -- getLabelTotals returns financial
 * data, so this must not repeat the pre-existing unauthenticated-route
 * gap found and fixed in categoryRoutes.ts (U2).
 */

import { Router } from 'express';
import * as labelController from '../controllers/labelController';
import { authenticate } from '../middlewares/activeAccountMiddleware';

const router = Router();

router.get('/', authenticate, labelController.getLabels);
router.get('/totals', authenticate, labelController.getLabelTotals);
router.post('/', authenticate, labelController.createLabel);
router.patch('/:id', authenticate, labelController.renameLabel);
// principles-exempt: P5-route-validation no request body
router.patch('/:id/disable', authenticate, labelController.disableLabel);
router.patch('/:id/enable', authenticate, labelController.enableLabel);

export default router;
