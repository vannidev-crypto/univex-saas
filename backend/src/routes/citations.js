const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, async (req, res) => {
  try {
    const { studentId, status } = req.query;
    const conds = ['pc.tenant_id=$1']; const params = [req.tenant_id]; let pi=2;
    if (req.user.role==='student') { conds.push(`pc.student_id=$${pi++}`); params.push(req.user.id); }
    else if (studentId) { conds.push(`pc.student_id=$${pi++}`); params.push(studentId); }
    if (status) { conds.push(`pc.status=$${pi++}`); params.push(status); }
    const rows = await db.all(
      `SELECT pc.*,u.first_name||' '||u.last_name AS student_name,i.first_name||' '||i.last_name AS issued_by_name
       FROM parent_citations pc JOIN users u ON pc.student_id=u.id JOIN users i ON pc.issued_by=i.id
       WHERE ${conds.join(' AND ')} ORDER BY pc.citation_date DESC`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/', authenticate, requireTenant, authorize('teacher','director','superuser','admin_staff'), async (req, res) => {
  try {
    const { studentId, reason, citationDate, citationTime, location, notes } = req.body;
    if (!studentId||!reason||!citationDate)
      return res.status(400).json({ success:false, message:'Datos incompletos.' });
    const id = uuidv4();
    await db.query(
      `INSERT INTO parent_citations (id,tenant_id,student_id,issued_by,reason,citation_date,citation_time,location,notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id,req.tenant_id,studentId,req.user.id,reason,citationDate,citationTime||null,location||null,notes||null]
    );
    await db.query(
      'INSERT INTO notifications (id,tenant_id,user_id,title,message,type) VALUES ($1,$2,$3,$4,$5,$6)',
      [uuidv4(),req.tenant_id,studentId,'Citatorio a padres',`Citatorio para el ${citationDate}`,'warning']
    );
    res.status(201).json({ success:true, message:'Citatorio emitido.', data:{ id } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.patch('/:id', authenticate, requireTenant, authorize('teacher','director','superuser','admin_staff'), async (req, res) => {
  const c = await db.one('SELECT id FROM parent_citations WHERE id=$1 AND tenant_id=$2', [req.params.id, req.tenant_id]);
  if (!c) return res.status(404).json({ success:false, message:'No encontrado.' });
  const { status, notes } = req.body;
  await db.query('UPDATE parent_citations SET status=COALESCE($1,status),notes=COALESCE($2,notes) WHERE id=$3',
    [status||null, notes||null, req.params.id]);
  res.json({ success:true, message:'Citatorio actualizado.' });
});

module.exports = router;
