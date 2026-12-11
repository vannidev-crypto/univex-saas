const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, async (req, res) => {
  try {
    const { careerId, year, period } = req.query;
    const conds = ['g.tenant_id=$1','g.is_active=true']; const params=[req.tenant_id]; let pi=2;
    if (careerId) { conds.push(`g.career_id=$${pi++}`); params.push(careerId); }
    if (year)     { conds.push(`g.school_year=$${pi++}`); params.push(year); }
    if (period)   { conds.push(`g.period=$${pi++}`);    params.push(period); }
    const rows = await db.all(
      `SELECT g.*,c.name AS career_name,
              COUNT(e.id)::int AS student_count
       FROM groups g LEFT JOIN careers c ON g.career_id=c.id
       LEFT JOIN enrollments e ON g.id=e.group_id AND e.status='active'
       WHERE ${conds.join(' AND ')} GROUP BY g.id,c.name ORDER BY g.name`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/', authenticate, requireTenant, authorize('superuser','director','admin_staff'), async (req, res) => {
  try {
    const { name, semester, careerId, schoolYear, period } = req.body;
    if (!name||!semester||!schoolYear||!period)
      return res.status(400).json({ success:false, message:'Datos incompletos.' });
    const id = uuidv4();
    await db.query(
      `INSERT INTO groups (id,tenant_id,career_id,name,semester,school_year,period) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id,req.tenant_id,careerId||null,name,parseInt(semester),schoolYear,period]
    );
    res.status(201).json({ success:true, message:'Grupo creado.', data:{ id } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/:id/enroll', authenticate, requireTenant, authorize('superuser','director','admin_staff','teacher'), async (req, res) => {
  try {
    const { studentId, schoolYear, period } = req.body;
    if (!studentId||!schoolYear||!period)
      return res.status(400).json({ success:false, message:'Datos incompletos.' });
    const exists = await db.one(
      'SELECT id FROM enrollments WHERE tenant_id=$1 AND student_id=$2 AND group_id=$3 AND school_year=$4 AND period=$5',
      [req.tenant_id, studentId, req.params.id, schoolYear, period]
    );
    if (exists) return res.status(409).json({ success:false, message:'Alumno ya inscrito en este grupo.' });
    await db.query(
      'INSERT INTO enrollments (id,tenant_id,student_id,group_id,school_year,period) VALUES ($1,$2,$3,$4,$5,$6)',
      [uuidv4(),req.tenant_id,studentId,req.params.id,schoolYear,period]
    );
    res.json({ success:true, message:'Alumno inscrito correctamente.' });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

module.exports = router;
