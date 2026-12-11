const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { db, insertTenantSettings, getSettings } = require('../../config/database');
const { authenticate, platformOnly, generateTokens } = require('../../middleware/auth');
const emailSvc = require('../../services/email');
const logger   = require('../../utils/logger');

router.use(authenticate, platformOnly);

/* ── Platform KPI stats ── */
router.get('/stats', async (req, res) => {
  try {
    const stats = await db.one(`
      SELECT
        (SELECT COUNT(*)::int FROM tenants) AS total_tenants,
        (SELECT COUNT(*)::int FROM tenants WHERE status='active') AS active_tenants,
        (SELECT COUNT(*)::int FROM tenants WHERE status='trial') AS trial_tenants,
        (SELECT COUNT(*)::int FROM tenants WHERE status='suspended') AS suspended_tenants,
        (SELECT COUNT(*)::int FROM tenants WHERE created_at > NOW()-INTERVAL '30 days') AS recent_tenants,
        (SELECT COUNT(*)::int FROM users WHERE is_active=true) AS total_users,
        (SELECT COUNT(*)::int FROM users WHERE role='student' AND is_active=true) AS total_students,
        (SELECT COUNT(*)::int FROM users WHERE role='teacher' AND is_active=true) AS total_teachers,
        (SELECT COUNT(*)::int FROM grades) AS total_grades,
        (SELECT COUNT(*)::int FROM conduct_reports) AS total_conduct,
        (SELECT COUNT(*)::int FROM active_sessions WHERE is_active=true AND last_activity > NOW()-INTERVAL '24 hours') AS active_today
    `);
    const planDist = await db.all(
      "SELECT plan, COUNT(*)::int AS count FROM tenants WHERE status IN ('active','trial') GROUP BY plan"
    );
    const planMap  = {};
    planDist.forEach(r => planMap[r.plan] = r.count);
    const planPrices = { starter:299, professional:599, enterprise:1299 };
    const mrr = Object.entries(planMap).reduce((sum,[plan,cnt]) => sum+(planPrices[plan]||0)*cnt, 0);

    res.json({ success:true, data:{
      tenants: { total:stats.total_tenants, active:stats.active_tenants, trial:stats.trial_tenants, suspended:stats.suspended_tenants, recent:stats.recent_tenants },
      users:   { total:stats.total_users, students:stats.total_students, teachers:stats.total_teachers },
      academic:{ grades:stats.total_grades, conductReports:stats.total_conduct },
      revenue: { mrr, arr:mrr*12 },
      activity:{ activeSessions:stats.active_today },
      planDistribution: planMap,
    }});
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── List tenants ── */
router.get('/tenants', async (req, res) => {
  try {
    const { status, plan, search, page=1, limit=20 } = req.query;
    const conds=['1=1']; const params=[]; let pi=1;
    if (status) { conds.push(`t.status=$${pi++}`); params.push(status); }
    if (plan)   { conds.push(`t.plan=$${pi++}`);   params.push(plan); }
    if (search) { conds.push(`(t.name ILIKE $${pi++} OR t.slug ILIKE $${pi} OR t.owner_email ILIKE $${pi++})`); params.push(`%${search}%`); }
    const offset = (page-1)*limit;
    const rows = await db.all(
      `SELECT t.*,
              (SELECT value FROM tenant_settings WHERE tenant_id=t.id AND key='school_name') AS school_name,
              (SELECT value FROM tenant_settings WHERE tenant_id=t.id AND key='school_logo') AS logo,
              (SELECT COUNT(*)::int FROM users WHERE tenant_id=t.id AND role='student' AND is_active=true) AS students,
              (SELECT COUNT(*)::int FROM users WHERE tenant_id=t.id AND role='teacher' AND is_active=true) AS teachers
       FROM tenants t WHERE ${conds.join(' AND ')} ORDER BY t.created_at DESC LIMIT $${pi++} OFFSET $${pi}`,
      [...params, parseInt(limit), offset]
    );
    const { count } = await db.one(`SELECT COUNT(*)::int FROM tenants t WHERE ${conds.join(' AND ')}`, params);
    res.json({ success:true, data:rows, total:count, page:parseInt(page) });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Tenant detail ── */
router.get('/tenants/:id', async (req, res) => {
  try {
    const t = await db.one('SELECT id,name,slug,plan,status,owner_email,max_students,max_teachers,trial_ends_at,subscription_ends_at,stripe_customer_id,stripe_subscription_id,custom_domain,created_at,updated_at FROM tenants WHERE id=$1', [req.params.id]);
    if (!t) return res.status(404).json({ success:false, message:'No encontrado.' });
    const settings = await getSettings(t.id);
    const stats = await db.one(`
      SELECT
        (SELECT COUNT(*)::int FROM users WHERE tenant_id=$1 AND role='student' AND is_active=true) AS students,
        (SELECT COUNT(*)::int FROM users WHERE tenant_id=$1 AND role='teacher' AND is_active=true) AS teachers,
        (SELECT COUNT(*)::int FROM groups WHERE tenant_id=$1 AND is_active=true) AS groups_count,
        (SELECT COUNT(*)::int FROM subjects WHERE tenant_id=$1 AND is_active=true) AS subjects,
        (SELECT COUNT(*)::int FROM grades WHERE tenant_id=$1) AS grades,
        (SELECT COUNT(*)::int FROM conduct_reports WHERE tenant_id=$1) AS conducts,
        (SELECT COUNT(*)::int FROM active_sessions WHERE tenant_id=$1 AND is_active=true AND last_activity>NOW()-INTERVAL '30 minutes') AS active_sessions
    `, [t.id]);
    const recentAudit = await db.all(
      `SELECT al.*,u.first_name||' '||u.last_name AS user_name,u.role
       FROM audit_log al LEFT JOIN users u ON al.user_id=u.id
       WHERE al.tenant_id=$1 ORDER BY al.created_at DESC LIMIT 15`, [t.id]
    );
    res.json({ success:true, data:{ tenant:t, settings, stats, recentAudit } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Create tenant ── */
router.post('/tenants', async (req, res) => {
  try {
    const { name, slug, plan, ownerEmail, ownerFirstName, ownerLastName, ownerPassword, schoolName, primaryColor, maxStudents, maxTeachers } = req.body;
    if (!name||!slug||!ownerEmail||!ownerFirstName||!ownerLastName||!ownerPassword)
      return res.status(400).json({ success:false, message:'Faltan campos requeridos.' });
    if (await db.one('SELECT id FROM tenants WHERE slug=$1',[slug]))
      return res.status(409).json({ success:false, message:`El slug "${slug}" ya está en uso.` });

    const selectedPlan = plan||'professional';
    const limits       = { starter:{s:100,t:10}, professional:{s:500,t:50}, enterprise:{s:5000,t:500} }[selectedPlan] || {s:500,t:50};
    const tenantId     = uuidv4(), adminId = uuidv4();
    const subEnd       = new Date(Date.now()+365*24*3600*1000).toISOString();
    const username     = ownerEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g,'_').substring(0,25)+'_su';
    const hash         = await bcrypt.hash(ownerPassword, parseInt(process.env.BCRYPT_ROUNDS||'12'));

    await db.transaction(async c => {
      await c.query(
        `INSERT INTO tenants (id,name,slug,plan,status,owner_email,max_students,max_teachers,subscription_ends_at)
         VALUES ($1,$2,$3,$4,'active',$5,$6,$7,$8)`,
        [tenantId,name,slug,selectedPlan,ownerEmail,maxStudents||limits.s,maxTeachers||limits.t,subEnd]
      );
      await insertTenantSettings(tenantId, { school_name:schoolName||name, email:ownerEmail, primary_color:primaryColor||'#1e40af' });
      await c.query(
        `INSERT INTO users (id,tenant_id,username,email,password_hash,role,first_name,last_name)
         VALUES ($1,$2,$3,$4,$5,'superuser',$6,$7)`,
        [adminId,tenantId,username,ownerEmail,hash,ownerFirstName,ownerLastName]
      );
      await c.query(
        `INSERT INTO platform_audit (id,admin_id,action,tenant_id,details,ip_address)
         VALUES ($1,$2,'CREATE_TENANT',$3,$4,$5)`,
        [uuidv4(),req.user.id,tenantId,`Created: ${name}`,req.ip]
      );
    });

    const appUrl  = process.env.APP_URL || 'http://localhost:3001';
    emailSvc.sendTenantCreated(ownerEmail, ownerFirstName, name, slug, username, `${appUrl}/?tenant=${slug}`);
    logger.info(`Tenant created by platform admin: ${name} (${slug})`);

    res.status(201).json({ success:true, message:'Institución creada.',
      data:{ tenant:{ id:tenantId,name,slug,plan:selectedPlan }, superuser:{ id:adminId,username,email:ownerEmail }, loginUrl:`/?tenant=${slug}` }
    });
  } catch(e) { logger.error('Create tenant:',e.message); res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Update tenant ── */
router.put('/tenants/:id', async (req, res) => {
  const t = await db.one('SELECT id FROM tenants WHERE id=$1',[req.params.id]);
  if (!t) return res.status(404).json({ success:false, message:'No encontrado.' });
  const { name, plan, status, maxStudents, maxTeachers, subscriptionEndsAt, customDomain } = req.body;
  await db.query(
    `UPDATE tenants SET name=COALESCE($1,name),plan=COALESCE($2,plan),status=COALESCE($3,status),
     max_students=COALESCE($4,max_students),max_teachers=COALESCE($5,max_teachers),
     subscription_ends_at=COALESCE($6,subscription_ends_at),custom_domain=COALESCE($7,custom_domain),updated_at=NOW()
     WHERE id=$8`,
    [name||null,plan||null,status||null,maxStudents||null,maxTeachers||null,subscriptionEndsAt||null,customDomain||null,req.params.id]
  );
  await db.query('INSERT INTO platform_audit (id,admin_id,action,tenant_id,details,ip_address) VALUES ($1,$2,$3,$4,$5,$6)',
    [uuidv4(),req.user.id,'UPDATE_TENANT',req.params.id,JSON.stringify(req.body).substring(0,200),req.ip]);
  res.json({ success:true, message:'Institución actualizada.' });
});

/* ── Suspend / Activate ── */
router.patch('/tenants/:id/suspend',  async (req,res) => changeTenantStatus(req,res,'suspended','SUSPEND_TENANT'));
router.patch('/tenants/:id/activate', async (req,res) => changeTenantStatus(req,res,'active','ACTIVATE_TENANT'));
router.delete('/tenants/:id',         async (req,res) => changeTenantStatus(req,res,'deleted','DELETE_TENANT'));

async function changeTenantStatus(req, res, newStatus, action) {
  const t = await db.one('SELECT id FROM tenants WHERE id=$1',[req.params.id]);
  if (!t) return res.status(404).json({ success:false, message:'No encontrado.' });
  await db.query('UPDATE tenants SET status=$1,updated_at=NOW() WHERE id=$2',[newStatus,req.params.id]);
  await db.query('INSERT INTO platform_audit (id,admin_id,action,tenant_id,details,ip_address) VALUES ($1,$2,$3,$4,$5,$6)',
    [uuidv4(),req.user.id,action,req.params.id,req.body.reason||'',req.ip]);
  res.json({ success:true, message:`Institución ${newStatus}.` });
}

/* ── Impersonation ── */
router.post('/tenants/:id/impersonate', async (req, res) => {
  try {
    const t = await db.one('SELECT id,name,slug,plan,status,owner_email,max_students,max_teachers,trial_ends_at,subscription_ends_at,stripe_customer_id,custom_domain,created_at,updated_at FROM tenants WHERE id=$1',[req.params.id]);
    if (!t) return res.status(404).json({ success:false, message:'No encontrado.' });
    const su = await db.one("SELECT id,tenant_id,username,email,password_hash,role,first_name,last_name,phone,avatar,is_active FROM users WHERE tenant_id=$1 AND role='superuser' AND is_active=true LIMIT 1",[t.id]);
    if (!su) return res.status(404).json({ success:false, message:'No hay superadmin en este tenant.' });
    const { accessToken } = generateTokens(su);
    await db.query('INSERT INTO platform_audit (id,admin_id,action,tenant_id,details,ip_address) VALUES ($1,$2,$3,$4,$5,$6)',
      [uuidv4(),req.user.id,'IMPERSONATE_TENANT',t.id,`As: ${su.username}`,req.ip]);
    logger.warn(`Platform admin ${req.user.username} impersonating ${t.slug}`);
    res.json({ success:true, message:`Acceso a ${t.name} concedido.`,
      data:{ accessToken, tenant:{ id:t.id,name:t.name,slug:t.slug },
             user:{ id:su.id,username:su.username,role:su.role,
                    firstName:su.first_name,lastName:su.last_name,
                    tenant_id:t.id,tenant_name:t.name,tenant_slug:t.slug } }
    });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Active sessions (global) ── */
router.get('/sessions', async (req, res) => {
  try {
    const rows = await db.all(`
      SELECT s.*,u.username,u.role,u.first_name,u.last_name,t.name AS tenant_name,t.slug AS tenant_slug
      FROM active_sessions s JOIN users u ON s.user_id=u.id JOIN tenants t ON s.tenant_id=t.id
      WHERE s.is_active=true AND s.last_activity > NOW()-INTERVAL '30 minutes'
      ORDER BY s.last_activity DESC LIMIT 200`);
    const byTenant = {};
    rows.forEach(r => { byTenant[r.tenant_id]=(byTenant[r.tenant_id]||0)+1; });
    res.json({ success:true, data:rows, total:rows.length, byTenant });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Subscriptions / billing overview ── */
router.get('/subscriptions', async (req, res) => {
  try {
    const planPrices = { starter:299, professional:599, enterprise:1299 };
    const tenants = await db.all(`
      SELECT t.id,t.name,t.slug,t.plan,t.status,t.subscription_ends_at,t.trial_ends_at,
             (SELECT COUNT(*)::int FROM users WHERE tenant_id=t.id AND role='student' AND is_active=true) AS students
      FROM tenants t ORDER BY t.created_at DESC`);
    const enriched = tenants.map(t => ({
      ...t,
      monthly_price:   planPrices[t.plan] || 0,
      days_remaining:  t.subscription_ends_at
        ? Math.max(0,Math.ceil((new Date(t.subscription_ends_at)-new Date())/86400000))
        : null,
    }));
    const mrr = enriched.filter(t=>t.status==='active').reduce((s,t)=>s+t.monthly_price,0);
    const expiringSoon = enriched.filter(t=>t.days_remaining!==null&&t.days_remaining<=30&&t.status==='active');
    res.json({ success:true, data:{ tenants:enriched, mrr, arr:mrr*12, expiringSoon } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

router.patch('/subscriptions/:tenantId', async (req, res) => {
  const { plan, subscriptionEndsAt } = req.body;
  const limits = { starter:{s:100,t:10}, professional:{s:500,t:50}, enterprise:{s:5000,t:500} }[plan]||{s:500,t:50};
  await db.query(
    `UPDATE tenants SET plan=COALESCE($1,plan),max_students=$2,max_teachers=$3,
     subscription_ends_at=COALESCE($4,subscription_ends_at),updated_at=NOW() WHERE id=$5`,
    [plan||null,limits.s,limits.t,subscriptionEndsAt||null,req.params.tenantId]
  );
  await db.query('INSERT INTO platform_audit (id,admin_id,action,tenant_id,details,ip_address) VALUES ($1,$2,$3,$4,$5,$6)',
    [uuidv4(),req.user.id,'UPDATE_SUBSCRIPTION',req.params.tenantId,`Plan: ${plan}`,req.ip]);
  res.json({ success:true, message:`Plan actualizado a ${plan}.` });
});

/* ── Platform audit ── */
router.get('/audit', async (req, res) => {
  try {
    const { tenantId, action, page=1, limit=50 } = req.query;
    const conds=['1=1']; const params=[]; let pi=1;
    if (tenantId) { conds.push(`pa.tenant_id=$${pi++}`); params.push(tenantId); }
    if (action)   { conds.push(`pa.action=$${pi++}`);    params.push(action); }
    const offset = (page-1)*limit;
    const rows = await db.all(
      `SELECT pa.*,adm.username AS admin_name,adm.first_name||' '||adm.last_name AS admin_full,t.name AS tenant_name
       FROM platform_audit pa
       LEFT JOIN platform_admins adm ON pa.admin_id=adm.id::text
       LEFT JOIN tenants t ON pa.tenant_id=t.id
       WHERE ${conds.join(' AND ')} ORDER BY pa.created_at DESC LIMIT $${pi++} OFFSET $${pi}`,
      [...params,parseInt(limit),(page-1)*limit]
    );
    const { count } = await db.one(`SELECT COUNT(*)::int FROM platform_audit pa WHERE ${conds.join(' AND ')}`, params);
    res.json({ success:true, data:rows, total:count });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Platform admins ── */
router.get('/admins', async (req, res) => {
  const rows = await db.all('SELECT id,username,email,first_name,last_name,is_active,last_login,created_at FROM platform_admins ORDER BY created_at');
  res.json({ success:true, data:rows });
});

router.post('/admins', async (req, res) => {
  try {
    const { username, email, password, firstName, lastName } = req.body;
    if (!username||!email||!password) return res.status(400).json({ success:false, message:'Datos incompletos.' });
    if (await db.one('SELECT id FROM platform_admins WHERE username=$1 OR email=$2',[username,email]))
      return res.status(409).json({ success:false, message:'Ya existe.' });
    const hash = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS||'12'));
    const id   = uuidv4();
    await db.query(
      'INSERT INTO platform_admins (id,username,email,password_hash,first_name,last_name) VALUES ($1,$2,$3,$4,$5,$6)',
      [id,username,email,hash,firstName||'',lastName||'']
    );
    res.status(201).json({ success:true, message:'Admin creado.', data:{ id,username,email } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Global search ── */
router.get('/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q||q.length<2) return res.status(400).json({ success:false, message:'Mínimo 2 caracteres.' });
    const tenants = await db.all(
      "SELECT id,name,slug,plan,status FROM tenants WHERE name ILIKE $1 OR slug ILIKE $1 OR owner_email ILIKE $1 LIMIT 5",
      [`%${q}%`]
    );
    const users = await db.all(
      `SELECT u.id,u.username,u.email,u.first_name,u.last_name,u.role,t.name AS tenant_name,t.slug AS tenant_slug
       FROM users u JOIN tenants t ON u.tenant_id=t.id
       WHERE u.first_name||' '||u.last_name||' '||u.username||' '||u.email ILIKE $1 LIMIT 10`,
      [`%${q}%`]
    );
    res.json({ success:true, data:{ tenants, users } });
  } catch(e) { res.status(500).json({ success:false, message:'Error.' }); }
});

/* ── Stripe webhook (no auth) ── */
module.exports = router;
