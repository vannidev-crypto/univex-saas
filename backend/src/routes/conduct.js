const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, async (req, res) => {
  try {
    const { studentId, type, status } = req.query;
    const conds = ['cr.tenant_id=$1']; const params = [req.tenant_id]; let pi=2;
    if (req.user.role==='student') { conds.push(`cr.student_id=$${pi++}`); params.push(req.user.id); }
    else if (studentId) { conds.push(`cr.student_id=$${pi++}`); params.push(studentId); }
    if (type)   { conds.push(`cr.type=$${pi++}`);   params.push(type); }
    if (status) { conds.push(`cr.status=$${pi++}`); params.push(status); }
    const rows = await db.all(
      `SELECT cr.*,u.first_name||' '||u.last_name AS student_name,r.first_name||' '||r.last_name AS reported_by_name
       FROM conduct_reports cr JOIN users u ON cr.student_id=u.id JOIN users r ON cr.reported_by=r.id
       WHERE ${conds.join(' AND ')} ORDER BY cr.created_at DESC`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/', authenticate, requireTenant, authorize('teacher','director','superuser','admin_staff'), async (req, res) => {
  try {
    const { studentId, type, severity, description, actionsTaken, date } = req.body;
    if (!studentId||!type||!severity||!description||!date)
      return res.status(400).json({ success:false, message:'Datos incompletos.' });
    const id = uuidv4();
    await db.query(
      `INSERT INTO conduct_reports (id,tenant_id,student_id,reported_by,type,severity,description,actions_taken,date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id,req.tenant_id,studentId,req.user.id,type,severity,description,actionsTaken||null,date]
    );
    await db.query(
      'INSERT INTO notifications (id,tenant_id,user_id,title,message,type) VALUES ($1,$2,$3,$4,$5,$6)',
      [uuidv4(),req.tenant_id,studentId,'Reporte de conducta',`Nuevo reporte: ${type}`,'warning']
    );
    res.status(201).json({ success:true, message:'Reporte registrado.', data:{ id } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.patch('/:id/resolve', authenticate, requireTenant, authorize('director','superuser','admin_staff'), async (req, res) => {
  const r = await db.one('SELECT id FROM conduct_reports WHERE id=$1 AND tenant_id=$2', [req.params.id, req.tenant_id]);
  if (!r) return res.status(404).json({ success:false, message:'No encontrado.' });
  await db.query("UPDATE conduct_reports SET status='resolved' WHERE id=$1", [req.params.id]);
  res.json({ success:true, message:'Reporte resuelto.' });
});

module.exports = router;
