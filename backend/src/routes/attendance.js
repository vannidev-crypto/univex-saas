const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, async (req, res) => {
  try {
    const { studentId, subjectId, groupId, startDate, endDate } = req.query;
    const conds  = ['a.tenant_id=$1'];
    const params = [req.tenant_id];
    let pi = 2;
    if (req.user.role==='student') { conds.push(`a.student_id=$${pi++}`); params.push(req.user.id); }
    else if (studentId) { conds.push(`a.student_id=$${pi++}`); params.push(studentId); }
    if (req.user.role==='teacher') { conds.push(`a.teacher_id=$${pi++}`); params.push(req.user.id); }
    if (subjectId) { conds.push(`a.subject_id=$${pi++}`); params.push(subjectId); }
    if (groupId)   { conds.push(`a.group_id=$${pi++}`);   params.push(groupId); }
    if (startDate) { conds.push(`a.date>=$${pi++}`);      params.push(startDate); }
    if (endDate)   { conds.push(`a.date<=$${pi++}`);      params.push(endDate); }
    const rows = await db.all(
      `SELECT a.*,u.first_name||' '||u.last_name AS student_name,s.name AS subject_name,g.name AS group_name
       FROM attendance a JOIN users u ON a.student_id=u.id JOIN subjects s ON a.subject_id=s.id JOIN groups g ON a.group_id=g.id
       WHERE ${conds.join(' AND ')} ORDER BY a.date DESC`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/', authenticate, requireTenant, authorize('teacher','superuser','director'), async (req, res) => {
  try {
    const records = Array.isArray(req.body) ? req.body : [req.body];
    for (const r of records) {
      await db.query(
        `INSERT INTO attendance (id,tenant_id,student_id,subject_id,teacher_id,group_id,date,status,justification)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (tenant_id,student_id,subject_id,date)
         DO UPDATE SET status=$8,justification=$9`,
        [uuidv4(),req.tenant_id,r.studentId,r.subjectId,req.user.id,r.groupId,r.date,r.status,r.justification||null]
      );
    }
    res.json({ success:true, message:`${records.length} asistencia(s) registrada(s).` });
  } catch(e) { res.status(500).json({ success:false, message:'Error al guardar asistencias.' }); }
});

module.exports = router;
