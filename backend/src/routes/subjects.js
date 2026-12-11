const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

router.get('/', authenticate, requireTenant, async (req, res) => {
  try {
    const { careerId, semester } = req.query;
    const conds = ['s.tenant_id=$1','s.is_active=true']; const params=[req.tenant_id]; let pi=2;
    if (careerId) { conds.push(`s.career_id=$${pi++}`); params.push(careerId); }
    if (semester) { conds.push(`s.semester=$${pi++}`);  params.push(parseInt(semester)); }
    const rows = await db.all(
      `SELECT s.*,c.name AS career_name FROM subjects s LEFT JOIN careers c ON s.career_id=c.id
       WHERE ${conds.join(' AND ')} ORDER BY s.semester,s.name`, params);
    res.json({ success:true, data:rows });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.post('/', authenticate, requireTenant, authorize('superuser','director'), async (req, res) => {
  try {
    const { name, code, credits, semester, careerId, description } = req.body;
    if (!name||!code||!semester) return res.status(400).json({ success:false, message:'Datos incompletos.' });
    const exists = await db.one('SELECT id FROM subjects WHERE tenant_id=$1 AND code=$2', [req.tenant_id, code]);
    if (exists) return res.status(409).json({ success:false, message:'Código ya existe.' });
    const id = uuidv4();
    await db.query(
      'INSERT INTO subjects (id,tenant_id,career_id,name,code,credits,semester,description) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id,req.tenant_id,careerId||null,name,code,credits||5,parseInt(semester),description||null]
    );
    res.status(201).json({ success:true, message:'Materia creada.', data:{ id } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.put('/:id', authenticate, requireTenant, authorize('superuser','director'), async (req, res) => {
  const s = await db.one('SELECT id FROM subjects WHERE id=$1 AND tenant_id=$2', [req.params.id, req.tenant_id]);
  if (!s) return res.status(404).json({ success:false, message:'No encontrada.' });
  const { name, credits, description, isActive } = req.body;
  await db.query(
    'UPDATE subjects SET name=COALESCE($1,name),credits=COALESCE($2,credits),description=COALESCE($3,description),is_active=COALESCE($4,is_active) WHERE id=$5',
    [name||null, credits||null, description||null, isActive!==undefined?!!isActive:null, req.params.id]
  );
  res.json({ success:true, message:'Materia actualizada.' });
});

module.exports = router;
