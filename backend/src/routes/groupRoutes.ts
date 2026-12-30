/**
 * Group Routes
 * 
 * All routes for group management (create, list, delete, add members).
 * Includes proper error handling and request validation.
 */

import { Router } from 'express';
import * as groupController from '../controllers/groupController';
import { authenticate } from '../middlewares/activeAccountMiddleware';
import { requireEmailVerified } from '../middlewares/emailVerificationMiddleware';

const router = Router();

/**
 * Group Management Routes
 * NOTE: All routes are protected with JWT authentication
 * Specific routes (:id/stats) must come BEFORE generic routes (:id)
 */

// Create a new group
// POST /api/groups
// Protected: Requires verified email
router.post('/', authenticate, requireEmailVerified, groupController.createGroup);

// Get all groups for current user
// GET /api/groups
router.get('/', authenticate, groupController.getGroups);

// Get group statistics (specific route BEFORE generic :id)
// GET /api/groups/:id/stats
router.get('/:id/stats', authenticate, groupController.getStats);

// NOTE: Group expenses now accessed via GET /api/expenses/group/:groupId
// (consolidated endpoint with proper authorization checks)

// Get a specific group (generic route AFTER specific ones)
// GET /api/groups/:id
router.get('/:id', authenticate, groupController.getGroupById);

// Add member to group by email (specific route BEFORE generic)
// Protected: Requires verified email (only creator can add members)
router.post('/:id/members/email', authenticate, requireEmailVerified, groupController.addMemberByEmail);

// Add member to group by ID
// POST /api/groups/:id/members
// Protected: Requires verified email, same as the /members/email sibling
router.post('/:id/members', authenticate, requireEmailVerified, groupController.addMember);

// Remove member from group
// DELETE /api/groups/:id/members/:memberId
router.delete('/:id/members/:memberId', authenticate, groupController.removeMember);

// Update/edit a group
// PATCH /api/groups/:id
router.patch('/:id', authenticate, groupController.updateGroup);

// Delete/deactivate group
// DELETE /api/groups/:id
router.delete('/:id', authenticate, groupController.deleteGroup);

export default router;
