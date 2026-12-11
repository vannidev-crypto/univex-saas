const express  = require('express');
const router   = express.Router();
const billing  = require('../services/billing');
const logger   = require('../utils/logger');

// Raw body needed for Stripe signature verification
router.post('/webhook', express.raw({ type:'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  try {
    await billing.handleWebhook(req.body, sig);
    res.json({ received: true });
  } catch(e) {
    logger.error('Stripe webhook error:', e.message);
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
