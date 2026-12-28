const express = require('express');
const warrantyController = require('../controllers/warranty.controller');
const authenticate = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authenticate);
router.get('/', warrantyController.listRecentWarranties);
router.get('/search', warrantyController.searchWarranty);
router.get('/expiring', warrantyController.getExpiringWarranties);
router.post('/', warrantyController.createWarranty);
router.delete('/:id', warrantyController.deleteWarranty);

module.exports = router;
