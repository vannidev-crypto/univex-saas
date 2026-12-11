const express = require('express');
const router  = express.Router();
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, authorize('superuser','director'), async (req, res) => {
  try {
    const { userId, action, entity, page=1, limit=50 } = req.query;
    const conds  = ['al.tenant_id=$1']; const params=[req.tenant_id]; let pi=2;
    if (userId) { conds.push(`al.user_id=$${pi++}`);  params.push(userId); }
    if (action) { conds.push(`al.action=$${pi++}`);   params.push(action); }
    if (entity) { conds.push(`al.entity=$${pi++}`);   params.push(entity); }
    const offset = (page-1)*limit;
    const rows   = await db.all(
      `SELECT al.*,u.username,u.role,u.first_name||' '||u.last_name AS full_name
       FROM audit_log al LEFT JOIN users u ON al.user_id=u.id
       WHERE ${conds.join(' AND ')} ORDER BY al.created_at DESC LIMIT $${pi++} OFFSET $${pi}`,
      [...params,parseInt(limit),offset]
    );
    const { count } = await db.one(`SELECT COUNT(*)::int FROM audit_log al WHERE ${conds.join(' AND ')}`, params);
    res.json({ success:true, data:rows, total:count });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

module.exports = router;
