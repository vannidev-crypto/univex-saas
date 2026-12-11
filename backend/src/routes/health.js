const express = require('express');
const router  = express.Router();
const { db }  = require('../config/database');

router.get('/', async (req, res) => {
  try {
    const start = Date.now();
    await db.query('SELECT 1');
    const dbMs = Date.now() - start;
    res.json({
      status:  'ok',
      version: '2.0.0',
      db:      `${dbMs}ms`,
      uptime:  `${Math.floor(process.uptime())}s`,
      memory:  `${Math.round(process.memoryUsage().heapUsed/1024/1024)}MB`,
      time:    new Date().toISOString(),
    });
  } catch(e) {
    res.status(503).json({ status: 'error', db: 'unreachable', error: e.message });
  }
});

module.exports = router;
