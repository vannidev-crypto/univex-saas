const express = require('express');
const router  = express.Router();
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/academic', authenticate, requireTenant, authorize('superuser','director','admin_staff'), async (req, res) => {
  try {
    const { year, period, groupId } = req.query;
    const tid = req.tenant_id;
    const y = year||'2024', p = period||'2024-A';
    const passing = parseFloat(
      (await db.one('SELECT value FROM tenant_settings WHERE tenant_id=$1 AND key=$2',[tid,'passing_score']))?.value||'6'
    );
    let gWhere = 'g.tenant_id=$1 AND g.school_year=$2 AND g.period=$3 AND g.final_score IS NOT NULL AND g.partial=4';
    const params = [tid,y,p];
    if (groupId) { gWhere += ' AND g.group_id=$4'; params.push(groupId); }

    const summary = await db.all(
      `SELECT grp.name AS group_name,
              COUNT(DISTINCT g.student_id)::int AS students,
              ROUND(AVG(g.final_score)::numeric,2) AS avg_score,
              COUNT(CASE WHEN g.final_score >= ${passing} THEN 1 END)::int AS passed,
              COUNT(CASE WHEN g.final_score < ${passing} THEN 1 END)::int AS failed
       FROM grades g JOIN groups grp ON g.group_id=grp.id
       WHERE ${gWhere} GROUP BY g.group_id,grp.name ORDER BY grp.name`, params
    );
    const topStudents = await db.all(
      `SELECT u.first_name||' '||u.last_name AS name, ROUND(AVG(g.final_score)::numeric,2) AS avg, grp.name AS group_name
       FROM grades g JOIN users u ON g.student_id=u.id JOIN groups grp ON g.group_id=grp.id
       WHERE ${gWhere} GROUP BY g.student_id,u.first_name,u.last_name,grp.name
       ORDER BY avg DESC LIMIT 10`, params
    );
    res.json({ success:true, data:{ summary, topStudents } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.get('/attendance-report', authenticate, requireTenant, authorize('superuser','director','admin_staff','teacher'), async (req, res) => {
  try {
    const { groupId, startDate, endDate } = req.query;
    if (!groupId) return res.status(400).json({ success:false, message:'groupId requerido.' });
    const conds  = ['a.tenant_id=$1','a.group_id=$2'];
    const params = [req.tenant_id, groupId]; let pi=3;
    if (startDate) { conds.push(`a.date>=$${pi++}`); params.push(startDate); }
    if (endDate)   { conds.push(`a.date<=$${pi++}`); params.push(endDate); }
    const rows = await db.all(
      `SELECT u.first_name||' '||u.last_name AS student_name,
              COUNT(*)::int AS total_classes,
              COUNT(CASE WHEN a.status='present' THEN 1 END)::int AS present,
              COUNT(CASE WHEN a.status='absent'  THEN 1 END)::int AS absent,
              COUNT(CASE WHEN a.status='late'    THEN 1 END)::int AS late,
              ROUND(COUNT(CASE WHEN a.status='present' THEN 1 END)*100.0/NULLIF(COUNT(*),0),1) AS attendance_pct
       FROM attendance a JOIN users u ON a.student_id=u.id
       WHERE ${conds.join(' AND ')} GROUP BY a.student_id,u.first_name,u.last_name ORDER BY u.last_name`, params
    );
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

module.exports = router;
