const express = require('express');
const router  = express.Router();
const { db }  = require('../config/database');
const { authenticate, requireTenant } = require('../middleware/auth');

router.get('/stats', authenticate, requireTenant, async (req, res) => {
  try {
    const { role, id } = req.user;
    const tid  = req.tenant_id;
    const data = {};
    const passing = parseFloat(
      (await db.one('SELECT value FROM tenant_settings WHERE tenant_id=$1 AND key=$2',[tid,'passing_score']))?.value||'6'
    );

    if (['superuser','director','admin_staff'].includes(role)) {
      const stats = await db.one(
        `SELECT
          (SELECT COUNT(*) FROM users WHERE tenant_id=$1 AND role='student' AND is_active=true)::int AS total_students,
          (SELECT COUNT(*) FROM users WHERE tenant_id=$1 AND role='teacher' AND is_active=true)::int AS total_teachers,
          (SELECT COUNT(*) FROM groups WHERE tenant_id=$1 AND is_active=true)::int AS total_groups,
          (SELECT COUNT(*) FROM subjects WHERE tenant_id=$1 AND is_active=true)::int AS total_subjects,
          (SELECT COUNT(*) FROM grades WHERE tenant_id=$1 AND final_score IS NULL)::int AS pending_grades,
          (SELECT COUNT(*) FROM grades WHERE tenant_id=$1 AND final_score IS NOT NULL AND final_score < $2 AND partial=4)::int AS extraordinary,
          (SELECT COUNT(*) FROM conduct_reports WHERE tenant_id=$1 AND status='open')::int AS conduct_reports,
          (SELECT COUNT(*) FROM parent_citations WHERE tenant_id=$1 AND status='pending')::int AS pending_citations`,
        [tid, passing]
      );
      Object.assign(data, {
        totalStudents:    stats.total_students,
        totalTeachers:    stats.total_teachers,
        totalGroups:      stats.total_groups,
        totalSubjects:    stats.total_subjects,
        pendingGrades:    stats.pending_grades,
        extraordinary:    stats.extraordinary,
        conductReports:   stats.conduct_reports,
        pendingCitations: stats.pending_citations,
      });
      data.recentActivity = await db.all(
        `SELECT al.*,u.first_name||' '||u.last_name AS user_name,u.role
         FROM audit_log al JOIN users u ON al.user_id=u.id
         WHERE al.tenant_id=$1 ORDER BY al.created_at DESC LIMIT 10`, [tid]
      );
    }

    if (role==='superuser') {
      const r = await db.one(
        `SELECT COUNT(*)::int AS cnt FROM active_sessions
         WHERE tenant_id=$1 AND is_active=true AND last_activity > NOW()-INTERVAL '30 minutes'`, [tid]
      );
      data.onlineUsers = r.cnt;
    }

    if (role==='teacher') {
      data.myGroups = await db.all(
        `SELECT DISTINCT g.id,g.name,COUNT(e.id)::int AS students
         FROM teacher_assignments ta JOIN groups g ON ta.group_id=g.id
         LEFT JOIN enrollments e ON g.id=e.group_id AND e.status='active'
         WHERE ta.tenant_id=$1 AND ta.teacher_id=$2 GROUP BY g.id`, [tid,id]
      );
      data.mySubjects = await db.all(
        `SELECT DISTINCT s.id,s.name,s.code FROM teacher_assignments ta JOIN subjects s ON ta.subject_id=s.id
         WHERE ta.tenant_id=$1 AND ta.teacher_id=$2`, [tid,id]
      );
      const r = await db.one(
        'SELECT COUNT(*)::int AS cnt FROM grades WHERE tenant_id=$1 AND teacher_id=$2 AND final_score IS NULL',[tid,id]);
      data.pendingGrades = r.cnt;
      const r2 = await db.one(
        "SELECT COUNT(*)::int AS cnt FROM attendance WHERE tenant_id=$1 AND teacher_id=$2 AND date=CURRENT_DATE",[tid,id]);
      data.todayAttendance = r2.cnt;
    }

    if (role==='student') {
      data.myGrades = await db.all(
        `SELECT g.*,s.name AS subject_name FROM grades g JOIN subjects s ON g.subject_id=s.id
         WHERE g.tenant_id=$1 AND g.student_id=$2 ORDER BY s.name,g.partial`, [tid,id]
      );
      const att = await db.one(
        `SELECT COUNT(*)::int AS total,
                COUNT(CASE WHEN status='absent' THEN 1 END)::int AS absences,
                COUNT(CASE WHEN status='present' THEN 1 END)::int AS present
         FROM attendance WHERE tenant_id=$1 AND student_id=$2`, [tid,id]
      );
      data.myAttendance    = att;
      data.myNotifications = await db.all(
        'SELECT id,title,message,type,is_read,created_at FROM notifications WHERE tenant_id=$1 AND user_id=$2 AND is_read=false ORDER BY created_at DESC LIMIT 5',[tid,id]);
      data.myCitations  = await db.all(
        "SELECT id,reason,citation_date,citation_time,location,status,notes FROM parent_citations WHERE tenant_id=$1 AND student_id=$2 AND status='pending' ORDER BY citation_date DESC",[tid,id]);
      data.myConduct    = await db.all(
        'SELECT id,type,severity,description,actions_taken,date,status,created_at FROM conduct_reports WHERE tenant_id=$1 AND student_id=$2 ORDER BY created_at DESC LIMIT 5',[tid,id]);
    }

    res.json({ success:true, data });
  } catch(e) { res.status(500).json({ success:false, message:'Error al cargar estadísticas.' }); }
});

module.exports = router;
