const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { db }  = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

const uploadDir = path.join(__dirname, '../uploads/avatars');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (r,f,cb) => cb(null, uploadDir),
    filename:    (r,f,cb) => cb(null, `av-${r.user.id}-${Date.now()}${path.extname(f.originalname)}`),
  }),
  limits: { fileSize: 5*1024*1024 },
  fileFilter: (r,f,cb) => {
    if (!f.mimetype.startsWith('image/')) return cb(new Error('Solo imágenes permitidas'));
    cb(null, true);
  },
});

/* ── Online sessions (superuser only) ── */
router.get('/online', authenticate, requireTenant, authorize('superuser'), async (req, res) => {
  const sessions = await db.all(
    `SELECT s.*,u.username,u.role,u.first_name,u.last_name
     FROM active_sessions s JOIN users u ON s.user_id=u.id
     WHERE s.tenant_id=$1 AND s.is_active=true AND s.last_activity > NOW()-INTERVAL '30 minutes'
     ORDER BY s.last_activity DESC`,
    [req.tenant_id]
  );
  res.json({ success:true, data:sessions });
});

/* ── List users ── */
router.get('/', authenticate, requireTenant, authorize('superuser','director','admin_staff'), async (req, res) => {
  try {
    const { role, active, search, page=1, limit=20 } = req.query;
    const offset = (page-1)*limit;
    const conds  = ['u.tenant_id=$1'];
    const params = [req.tenant_id];
    let   pi     = 2;

    if (req.user.role === 'director') { conds.push("u.role != 'superuser'"); }
    if (role)   { conds.push(`u.role=$${pi++}`);       params.push(role); }
    if (active !== undefined) { conds.push(`u.is_active=$${pi++}`); params.push(active==='true'); }
    if (search) {
      conds.push(`(u.first_name||' '||u.last_name||' '||u.username||' '||u.email ILIKE $${pi++})`);
      params.push(`%${search}%`);
    }

    const where = conds.join(' AND ');
    const users = await db.all(
      `SELECT id,username,email,role,first_name,last_name,phone,avatar,is_active,last_login,created_at
       FROM users u WHERE ${where} ORDER BY created_at DESC LIMIT $${pi++} OFFSET $${pi}`,
      [...params, parseInt(limit), offset]
    );
    const { count } = await db.one(`SELECT COUNT(*) FROM users u WHERE ${where}`, params);
    res.json({ success:true, data:users, total:parseInt(count) });
  } catch(e) { res.status(500).json({ success:false, message:'Error al cargar usuarios.' }); }
});

/* ── Create user ── */
router.post('/', authenticate, requireTenant, authorize('superuser','director','teacher','admin_staff'), async (req, res) => {
  try {
    const { username, email, password, role, firstName, lastName, phone } = req.body;
    if (!username||!email||!password||!role||!firstName||!lastName)
      return res.status(400).json({ success:false, message:'Datos incompletos.' });
    if (req.user.role==='teacher' && role!=='student')
      return res.status(403).json({ success:false, message:'Profesores solo pueden registrar alumnos.' });
    if (['director','admin_staff'].includes(req.user.role) && role==='superuser')
      return res.status(403).json({ success:false, message:'No permitido.' });

    // Plan limits
    const tenant = await db.one('SELECT max_students,max_teachers FROM tenants WHERE id=$1', [req.tenant_id]);
    if (role==='student') {
      const { count } = await db.one("SELECT COUNT(*) FROM users WHERE tenant_id=$1 AND role='student' AND is_active=true", [req.tenant_id]);
      if (parseInt(count) >= tenant.max_students)
        return res.status(403).json({ success:false, message:`Límite de alumnos alcanzado (${tenant.max_students}). Actualiza tu plan.` });
    }

    const existing = await db.one('SELECT id FROM users WHERE tenant_id=$1 AND (username=$2 OR email=$3)', [req.tenant_id, username, email]);
    if (existing) return res.status(409).json({ success:false, message:'Usuario o email ya existe en esta institución.' });

    const hash = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS||'12'));
    const id   = uuidv4();
    await db.query(
      `INSERT INTO users (id,tenant_id,username,email,password_hash,role,first_name,last_name,phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id,req.tenant_id,username,email,hash,role,firstName,lastName,phone||null]
    );
    res.status(201).json({ success:true, message:'Usuario creado.', data:{ id,username,email,role } });
  } catch(e) { res.status(500).json({ success:false, message:'Error al crear usuario.' }); }
});

/* ── Update user ── */
router.put('/:id', authenticate, requireTenant, authorize('superuser','director','admin_staff'), async (req, res) => {
  try {
    const u = await db.one('SELECT id,tenant_id,first_name,last_name,phone,email,is_active FROM users WHERE id=$1 AND tenant_id=$2', [req.params.id, req.tenant_id]);
    if (!u) return res.status(404).json({ success:false, message:'Usuario no encontrado.' });
    const { firstName, lastName, phone, email, isActive } = req.body;
    await db.query(
      `UPDATE users SET first_name=$1,last_name=$2,phone=$3,email=$4,is_active=$5,updated_at=NOW()
       WHERE id=$6 AND tenant_id=$7`,
      [firstName||u.first_name, lastName||u.last_name, phone!==undefined?phone:u.phone,
       email||u.email, isActive!==undefined?!!isActive:u.is_active,
       req.params.id, req.tenant_id]
    );
    res.json({ success:true, message:'Usuario actualizado.' });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Deactivate user ── */
router.delete('/:id', authenticate, requireTenant, authorize('superuser'), async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ success:false, message:'No puede desactivarse a sí mismo.' });
  const u = await db.one('SELECT id FROM users WHERE id=$1 AND tenant_id=$2', [req.params.id, req.tenant_id]);
  if (!u) return res.status(404).json({ success:false, message:'No encontrado.' });
  await db.query('UPDATE users SET is_active=false,updated_at=NOW() WHERE id=$1', [req.params.id]);
  res.json({ success:true, message:'Usuario desactivado.' });
});

/* ── Avatar upload ── */
router.post('/avatar', authenticate, requireTenant, upload.single('avatar'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success:false, message:'Sin archivo.' });
  const url = `/uploads/avatars/${req.file.filename}`;
  await db.query('UPDATE users SET avatar=$1 WHERE id=$2 AND tenant_id=$3', [url, req.user.id, req.tenant_id]);
  res.json({ success:true, data:{ avatar:url } });
});

module.exports = router;
