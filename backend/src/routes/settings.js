const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { db, getSettings, setSetting } = require('../config/database');
const { authenticate, authorize, requireTenant } = require('../middleware/auth');

const logoDir = path.join(__dirname, '../uploads/logos');
if (!fs.existsSync(logoDir)) fs.mkdirSync(logoDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (r,f,cb) => cb(null, logoDir),
    filename:    (r,f,cb) => cb(null, `logo-${Date.now()}${path.extname(f.originalname)}`),
  }),
  limits: { fileSize: 5*1024*1024 },
  fileFilter: (r,f,cb) => {
    if (!f.mimetype.startsWith('image/')) return cb(new Error('Solo imágenes'));
    cb(null, true);
  },
});

/* Resolve tenant from request (public route — no JWT) */
async function resolveTenantId(req) {
  // 1. Query ?tenant=slug
  if (req.query.tenant) {
    const t = await db.one("SELECT id FROM tenants WHERE slug=$1 AND status IN ('active','trial')", [req.query.tenant]);
    if (t) return t.id;
  }
  // 2. Header X-Tenant-Slug
  const slug = req.headers['x-tenant-slug'];
  if (slug) {
    const t = await db.one("SELECT id FROM tenants WHERE slug=$1 AND status IN ('active','trial')", [slug]);
    if (t) return t.id;
  }
  // 3. Subdomain
  const host = req.headers.host || '';
  const sub  = host.split('.')[0];
  if (sub && !['localhost','www','app'].includes(sub)) {
    const t = await db.one("SELECT id FROM tenants WHERE slug=$1 AND status IN ('active','trial')", [sub]);
    if (t) return t.id;
  }
  return null;
}

/* GET /api/settings — PUBLIC branding (NO cross-tenant fallback) */
router.get('/', async (req, res) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) {
      return res.json({ success:true, data:{
        school_name:'UniVex', school_motto:'Sistema de Gestión Universitaria',
        school_logo:'', primary_color:'#1e40af', secondary_color:'#7c3aed', accent_color:'#f59e0b',
      }});
    }
    const settings = await getSettings(tenantId);
    res.json({ success:true, data:settings });
  } catch(e) {
    res.json({ success:true, data:{ school_logo:'' } });
  }
});

/* GET /api/settings/tenant — AUTHENTICATED (settings page) */
router.get('/tenant', authenticate, requireTenant, async (req, res) => {
  const settings = await getSettings(req.tenant_id);
  res.json({ success:true, data:settings });
});

/* PUT /api/settings — Update settings */
router.put('/', authenticate, requireTenant, authorize('superuser','director'), async (req, res) => {
  const allowed = ['school_name','school_motto','primary_color','secondary_color','accent_color',
    'school_address','school_phone','school_email','current_period','current_year',
    'max_absences_percent','extraordinary_min_score','passing_score'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) await setSetting(req.tenant_id, key, req.body[key]);
  }
  res.json({ success:true, message:'Configuración actualizada.' });
});

/* POST /api/settings/logo */
router.post('/logo', authenticate, requireTenant, authorize('superuser','director'), upload.single('logo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success:false, message:'Sin archivo.' });
  const logoUrl = `/uploads/logos/${req.file.filename}`;
  await setSetting(req.tenant_id, 'school_logo', logoUrl);
  res.json({ success:true, message:'Logo actualizado.', data:{ logo:logoUrl } });
});

module.exports = router;
