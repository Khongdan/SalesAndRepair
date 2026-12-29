const express = require('express');
const authenticate = require('../middleware/auth.middleware');
const scanSessionController = require('../controllers/scanSession.controller');

const router = express.Router();

router.use(authenticate);

router.post('/', scanSessionController.createSession);
router.get('/:sessionId', scanSessionController.getSession);
router.get('/:sessionId/stream', scanSessionController.streamSession);
router.post('/:sessionId/phone-ping', scanSessionController.phonePing);
router.post('/:sessionId/scan', scanSessionController.submitScan);
router.delete('/:sessionId', scanSessionController.closeSession);

module.exports = router;
