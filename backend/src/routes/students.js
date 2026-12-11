const express = require('express');
const router  = express.Router();
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, authorize('superuser','director','teacher','admin_staff'), async (req, res) => {
  try {
    const { groupId, search } = req.query;
    const conds  = ["u.tenant_id=$1","u.role='student'","u.is_active=true"];
    const params = [req.tenant_id];
    let pi = 2;
    if (search) { conds.push(`(u.first_name||' '||u.last_name||' '||u.username ILIKE $${pi++})`); params.push(`%${search}%`); }
    if (groupId) { conds.push(`e.group_id=$${pi++}`); params.push(groupId); }
    const rows = await db.all(
      `SELECT u.id,u.username,u.email,u.first_name,u.last_name,u.phone,u.avatar,
              e.status AS enrollment_status, e.school_year, e.period,
              g.name AS group_name, c.name AS career_name
       FROM users u
       LEFT JOIN enrollments e ON u.id=e.student_id AND u.tenant_id=e.tenant_id
       LEFT JOIN groups g ON e.group_id=g.id
       LEFT JOIN careers c ON g.career_id=c.id
       WHERE ${conds.join(' AND ')} ORDER BY u.last_name,u.first_name`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.get('/:id/profile', authenticate, requireTenant, async (req, res) => {
  try {
    const targetId = req.params.id;
    if (req.user.role==='student' && req.user.id!==targetId)
      return res.status(403).json({ success:false, message:'Acceso denegado.' });

    const user = await db.one(
      "SELECT id,username,email,first_name,last_name,phone,avatar,created_at FROM users WHERE id=$1 AND tenant_id=$2 AND role='student'",
      [targetId, req.tenant_id]
    );
    if (!user) return res.status(404).json({ success:false, message:'Alumno no encontrado.' });

    const enrollment = await db.one(
      `SELECT e.*,g.name AS group_name,g.semester,c.name AS career_name
       FROM enrollments e JOIN groups g ON e.group_id=g.id LEFT JOIN careers c ON g.career_id=c.id
       WHERE e.student_id=$1 AND e.tenant_id=$2 ORDER BY e.enrollment_date DESC LIMIT 1`,
      [targetId, req.tenant_id]
    );
    const grades = await db.all(
      `SELECT g.*,s.name AS subject_name,s.code AS subject_code
       FROM grades g JOIN subjects s ON g.subject_id=s.id
       WHERE g.student_id=$1 AND g.tenant_id=$2 ORDER BY s.name,g.partial`,
      [targetId, req.tenant_id]
    );
    const attendance = await db.all(
      `SELECT a.status, COUNT(*)::int AS count, s.name AS subject_name
       FROM attendance a JOIN subjects s ON a.subject_id=s.id
       WHERE a.student_id=$1 AND a.tenant_id=$2 GROUP BY a.subject_id,a.status,s.name`,
      [targetId, req.tenant_id]
    );
    const conducts = await db.all(
      `SELECT cr.*,u.first_name||' '||u.last_name AS reported_by_name
       FROM conduct_reports cr JOIN users u ON cr.reported_by=u.id
       WHERE cr.student_id=$1 AND cr.tenant_id=$2 ORDER BY cr.created_at DESC LIMIT 10`,
      [targetId, req.tenant_id]
    );
    const citations = await db.all(
      `SELECT pc.*,u.first_name||' '||u.last_name AS issued_by_name
       FROM parent_citations pc JOIN users u ON pc.issued_by=u.id
       WHERE pc.student_id=$1 AND pc.tenant_id=$2 ORDER BY pc.citation_date DESC`,
      [targetId, req.tenant_id]
    );
    const notifications = await db.all(
      'SELECT id,title,message,type,is_read,created_at FROM notifications WHERE user_id=$1 AND tenant_id=$2 AND is_read=false ORDER BY created_at DESC LIMIT 10',
      [targetId, req.tenant_id]
    );
    res.json({ success:true, data:{ user, enrollment, grades, attendance, conducts, citations, notifications } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

module.exports = router;
