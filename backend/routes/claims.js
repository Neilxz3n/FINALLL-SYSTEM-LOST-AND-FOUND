const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/claimController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

// GET  /api/claims          – list (admin: all | user: own)
router.get('/',              verifyToken, ctrl.getAll);
// GET  /api/claims/:id      – single claim (admin or owner)
router.get('/:id',           verifyToken, ctrl.getOne);
// POST /api/claims          – submit claim (any logged-in user)
router.post('/',             verifyToken, ctrl.create);
// PATCH /api/claims/:id/status – admin approve/reject/claimed
router.patch('/:id/status',  verifyToken, requireAdmin, ctrl.updateStatus);
// DELETE /api/claims/:id    – delete (admin or owner if pending)
router.delete('/:id',        verifyToken, ctrl.remove);

module.exports = router;
