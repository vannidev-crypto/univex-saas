const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/rankings', authenticate, requireTenant, async (req, res) => {
  try {
    const { groupId, period, year } = req.query;
    if (!groupId) return res.status(400).json({ success:false, message:'groupId requerido.' });
    const rows = await db.all(
      `SELECT u.id, u.first_name||' '||u.last_name AS student_name,
              ROUND(AVG(g.final_score)::numeric,2) AS average,
              COUNT(DISTINCT g.subject_id) AS subjects_count,
              grp.name AS group_name
       FROM grades g
       JOIN users u   ON g.student_id=u.id
       JOIN groups grp ON g.group_id=grp.id
       WHERE g.tenant_id=$1 AND g.group_id=$2 AND g.school_year=$3 AND g.period=$4
         AND g.final_score IS NOT NULL
       GROUP BY u.id,grp.name ORDER BY average DESC LIMIT 10`,
      [req.tenant_id, groupId, year||'2024', period||'2024-A']
    );
    res.json({ success:true, data: rows.map((r,i)=>({...r,rank:i+1})) });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.get('/extraordinary', authenticate, requireTenant, authorize('superuser','director','admin_staff','teacher'), async (req, res) => {
  try {
    const { year, period, groupId } = req.query;
    const passing = parseFloat(
      (await db.one('SELECT value FROM tenant_settings WHERE tenant_id=$1 AND key=$2', [req.tenant_id,'passing_score']))?.value || '6'
    );
    let sql = `SELECT u.id, u.first_name||' '||u.last_name AS student_name, u.email,
                      s.name AS subject_name, s.code AS subject_code,
                      g.final_score, grp.name AS group_name
               FROM grades g
               JOIN users u   ON g.student_id=u.id
               JOIN subjects s ON g.subject_id=s.id
               JOIN groups grp ON g.group_id=grp.id
               WHERE g.tenant_id=$1 AND g.school_year=$2 AND g.period=$3
                 AND g.final_score IS NOT NULL AND g.final_score < $4
                 AND g.is_extraordinary=false AND g.partial=4`;
    const params = [req.tenant_id, year||'2024', period||'2024-A', passing];
    if (groupId) { sql += ` AND g.group_id=$5`; params.push(groupId); }
    sql += ' ORDER BY u.last_name,s.name';
    const rows = await db.all(sql, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.get('/', authenticate, requireTenant, async (req, res) => {
  try {
    const { studentId, subjectId, groupId, period, year, partial } = req.query;
    const conds  = ['g.tenant_id=$1'];
    const params = [req.tenant_id];
    let pi = 2;
    if (req.user.role==='student') { conds.push(`g.student_id=$${pi++}`); params.push(req.user.id); }
    else if (studentId) { conds.push(`g.student_id=$${pi++}`); params.push(studentId); }
    if (req.user.role==='teacher') { conds.push(`g.teacher_id=$${pi++}`); params.push(req.user.id); }
    if (subjectId) { conds.push(`g.subject_id=$${pi++}`); params.push(subjectId); }
    if (groupId)   { conds.push(`g.group_id=$${pi++}`);   params.push(groupId); }
    if (period)    { conds.push(`g.period=$${pi++}`);     params.push(period); }
    if (year)      { conds.push(`g.school_year=$${pi++}`);params.push(year); }
    if (partial)   { conds.push(`g.partial=$${pi++}`);    params.push(parseInt(partial)); }
    const rows = await db.all(
      `SELECT g.*,
              u.first_name||' '||u.last_name AS student_name,
              s.name AS subject_name, s.code AS subject_code,
              grp.name AS group_name,
              t.first_name||' '||t.last_name AS teacher_name
       FROM grades g
       JOIN users u    ON g.student_id=u.id
       JOIN subjects s  ON g.subject_id=s.id
       JOIN groups grp  ON g.group_id=grp.id
       JOIN users t     ON g.teacher_id=t.id
       WHERE ${conds.join(' AND ')} ORDER BY u.last_name,s.name,g.partial`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/', authenticate, requireTenant, authorize('teacher','superuser','director'), async (req, res) => {
  try {
    const { studentId,subjectId,groupId,partial,score,period,year,comments } = req.body;
    if (!studentId||!subjectId||!groupId||!partial||score===undefined||!period||!year)
      return res.status(400).json({ success:false, message:'Datos incompletos.' });
    if (score < 0 || score > 10)
      return res.status(400).json({ success:false, message:'Calificación inválida (0-10).' });
    if (req.user.role==='teacher') {
      const a = await db.one(
        'SELECT id FROM teacher_assignments WHERE tenant_id=$1 AND teacher_id=$2 AND subject_id=$3 AND group_id=$4',
        [req.tenant_id, req.user.id, subjectId, groupId]
      );
      if (!a) return res.status(403).json({ success:false, message:'Sin permiso para este grupo/materia.' });
    }
    const existing = await db.one(
      'SELECT id FROM grades WHERE tenant_id=$1 AND student_id=$2 AND subject_id=$3 AND group_id=$4 AND school_year=$5 AND period=$6 AND partial=$7',
      [req.tenant_id,studentId,subjectId,groupId,year,period,parseInt(partial)]
    );
    if (existing) {
      await db.query(
        'UPDATE grades SET score=$1,comments=$2,submitted_at=NOW(),updated_at=NOW() WHERE id=$3',
        [parseFloat(score), comments||null, existing.id]
      );
      return res.json({ success:true, message:'Calificación actualizada.', data:{ id:existing.id } });
    }
    const id = uuidv4();
    await db.query(
      `INSERT INTO grades (id,tenant_id,student_id,subject_id,teacher_id,group_id,
        school_year,period,partial,score,submitted_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())`,
      [id,req.tenant_id,studentId,subjectId,req.user.id,groupId,year,period,parseInt(partial),parseFloat(score)]
    );
    if (comments) await db.query('UPDATE grades SET comments=$1 WHERE id=$2', [comments, id]);
    // final_score is auto-calculated by PostgreSQL trigger
    res.status(201).json({ success:true, message:'Calificación registrada.', data:{ id } });
  } catch(e) { res.status(500).json({ success:false, message:'Error al guardar calificación.' }); }
});

router.patch('/:id/validate', authenticate, requireTenant, authorize('admin_staff','director','superuser'), async (req, res) => {
  const g = await db.one('SELECT id FROM grades WHERE id=$1 AND tenant_id=$2', [req.params.id, req.tenant_id]);
  if (!g) return res.status(404).json({ success:false, message:'No encontrada.' });
  await db.query('UPDATE grades SET validated_by=$1,validated_at=NOW() WHERE id=$2', [req.user.id, req.params.id]);
  res.json({ success:true, message:'Calificación validada.' });
});

module.exports = router;
