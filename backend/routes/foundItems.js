const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/foundItemController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

// GET  /api/found-items          – list all (with optional ?status=&category=&search=)
router.get('/',             verifyToken, ctrl.getAll);
// GET  /api/found-items/:id      – single item
router.get('/:id',          verifyToken, ctrl.getOne);
// POST /api/found-items          – create (any logged-in user)
router.post('/',            verifyToken, ctrl.create);
// PUT  /api/found-items/:id      – update (owner or admin)
router.put('/:id',          verifyToken, ctrl.update);
// PATCH /api/found-items/:id/status – admin status update
router.patch('/:id/status', verifyToken, requireAdmin, ctrl.updateStatus);
// DELETE /api/found-items/:id    – delete (owner or admin)
router.delete('/:id',       verifyToken, ctrl.remove);

module.exports = router;
