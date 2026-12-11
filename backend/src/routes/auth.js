const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcryptjs');
const crypto  = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { db }   = require('../config/database');
const { generateTokens, generatePlatformToken, authenticate } = require('../middleware/auth');
const logger   = require('../utils/logger');
const emailSvc = require('../services/email');

/* ── Tenant login ── */
router.post('/login', async (req, res) => {
  try {
    const { username, password, tenant_slug } = req.body;
    if (!username || !password || !tenant_slug)
      return res.status(400).json({ success:false, message:'usuario, contraseña e institución son requeridos.' });

    const tenant = await db.one(
      "SELECT id,name,slug,status FROM tenants WHERE slug=$1",
      [tenant_slug]
    );
    if (!tenant)
      return res.status(404).json({ success:false, message:'Institución no encontrada.' });
    if (tenant.status !== 'active' && tenant.status !== 'trial')
      return res.status(403).json({ success:false, message:'Institución suspendida. Contacta a soporte.' });

    const user = await db.one(
      "SELECT id,tenant_id,username,email,password_hash,role,first_name,last_name,phone,avatar,is_active,last_login FROM users WHERE tenant_id=$1 AND (username=$2 OR email=$2)",
      [tenant.id, username]
    );
    // Timing-safe: always run bcrypt even if user not found
    const hash = user?.password_hash || '$2a$12$invalidhashfortimingprotectiononly0000000000';
    const valid = await bcrypt.compare(password, hash);

    if (!user || !valid)
      return res.status(401).json({ success:false, message:'Credenciales incorrectas.' });
    if (!user.is_active)
      return res.status(403).json({ success:false, message:'Cuenta desactivada. Contacta al administrador.' });

    const { accessToken, refreshToken } = generateTokens(user);
    const tokenHash = crypto.createHash('sha256').update(accessToken).digest('hex');

    await db.query(
      `INSERT INTO active_sessions (id,tenant_id,user_id,token_hash,ip_address,user_agent)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [uuidv4(), tenant.id, user.id, tokenHash,
       req.ip, (req.headers['user-agent']||'').substring(0,200)]
    );
    await db.query('UPDATE users SET last_login=NOW() WHERE id=$1', [user.id]);

    logger.info(`Login: ${user.username} @ ${tenant.slug} (${user.role}) from ${req.ip}`);
    res.json({
      success: true,
      message: 'Sesión iniciada correctamente.',
      data: {
        accessToken, refreshToken,
        user: {
          id: user.id, username: user.username, email: user.email,
          role: user.role, firstName: user.first_name, lastName: user.last_name,
          avatar: user.avatar, tenant_id: tenant.id,
          tenant_name: tenant.name, tenant_slug: tenant.slug,
        },
      },
    });
  } catch(e) {
    logger.error('Login error:', e.message);
    res.status(500).json({ success:false, message:'Error al iniciar sesión.' });
  }
});

/* ── Platform admin login ── */
router.post('/platform/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ success:false, message:'Datos requeridos.' });

    const admin = await db.one(
      "SELECT id,username,email,password_hash,first_name,last_name,is_active,last_login FROM platform_admins WHERE username=$1 OR email=$1", [username]
    );
    const hash  = admin?.password_hash || '$2a$12$invalidhashfortimingprotectiononly0000000000';
    const valid = await bcrypt.compare(password, hash);

    if (!admin || !valid)
      return res.status(401).json({ success:false, message:'Credenciales incorrectas.' });
    if (!admin.is_active)
      return res.status(403).json({ success:false, message:'Cuenta desactivada.' });

    const { accessToken, refreshToken } = generatePlatformToken(admin);
    await db.query('UPDATE platform_admins SET last_login=NOW() WHERE id=$1', [admin.id]);

    logger.info(`Platform login: ${admin.username} from ${req.ip}`);
    res.json({
      success: true, message: 'Acceso al panel de plataforma concedido.',
      data: {
        accessToken, refreshToken,
        admin: {
          id: admin.id, username: admin.username, email: admin.email,
          role: 'platform_admin', firstName: admin.first_name, lastName: admin.last_name,
        },
      },
    });
  } catch(e) {
    logger.error('Platform login error:', e.message);
    res.status(500).json({ success:false, message:'Error.' });
  }
});

/* ── Logout ── */
router.post('/logout', authenticate, async (req, res) => {
  try {
    const tokenHash = crypto.createHash('sha256').update(req.token).digest('hex');
    await db.query('UPDATE active_sessions SET is_active=false WHERE token_hash=$1', [tokenHash]);
    res.json({ success:true, message:'Sesión cerrada.' });
  } catch(e) {
    res.status(500).json({ success:false, message:'Error.' });
  }
});

/* ── Me ── */
router.get('/me', authenticate, async (req, res) => {
  try {
    if (req.user.is_platform_admin) {
      const a = await db.one('SELECT id,username,email,first_name,last_name,last_login FROM platform_admins WHERE id=$1', [req.user.id]);
      return res.json({ success:true, data:{ ...a, role:'platform_admin', is_platform_admin:true } });
    }
    const u = await db.one('SELECT id,username,email,role,first_name,last_name,phone,avatar,last_login FROM users WHERE id=$1 AND tenant_id=$2', [req.user.id, req.tenant_id]);
    if (!u) return res.status(404).json({ success:false, message:'No encontrado.' });
    res.json({ success:true, data:u });
  } catch(e) {
    res.status(500).json({ success:false, message:'Error.' });
  }
});

/* ── Change password ── */
router.post('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword)
      return res.status(400).json({ success:false, message:'Campos requeridos.' });
    if (newPassword.length < 8)
      return res.status(400).json({ success:false, message:'Contraseña mínimo 8 caracteres.' });
    if (!/(?=.*[A-Z])(?=.*[a-z])(?=.*\d)/.test(newPassword))
      return res.status(400).json({ success:false, message:'Debe incluir mayúscula, minúscula y número.' });

    const tbl  = req.user.is_platform_admin ? 'platform_admins' : 'users';
    const cond = req.user.is_platform_admin ? 'id=$1' : 'id=$1 AND tenant_id=$2';
    const params = req.user.is_platform_admin ? [req.user.id] : [req.user.id, req.tenant_id];
    const row = await db.one(`SELECT password_hash FROM ${tbl} WHERE ${cond}`, params);
    if (!row) return res.status(404).json({ success:false, message:'Usuario no encontrado.' });

    const valid = await bcrypt.compare(currentPassword, row.password_hash);
    if (!valid) return res.status(400).json({ success:false, message:'Contraseña actual incorrecta.' });

    const hash = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS||'12'));
    await db.query(`UPDATE ${tbl} SET password_hash=$1,updated_at=NOW() WHERE id=$2`, [hash, req.user.id]);
    res.json({ success:true, message:'Contraseña actualizada correctamente.' });
  } catch(e) {
    res.status(500).json({ success:false, message:'Error.' });
  }
});

/* ── Forgot password ── */
router.post('/forgot-password', async (req, res) => {
  try {
    const { email, tenant_slug } = req.body;
    if (!email || !tenant_slug)
      return res.status(400).json({ success:false, message:'Email e institución requeridos.' });

    const tenant = await db.one("SELECT id FROM tenants WHERE slug=$1 AND status IN ('active','trial')", [tenant_slug]);
    if (!tenant) return res.json({ success:true, message:'Si el email existe, recibirás instrucciones.' });

    const user = await db.one('SELECT id,email,first_name FROM users WHERE tenant_id=$1 AND email=$2 AND is_active=true', [tenant.id, email]);
    if (!user) return res.json({ success:true, message:'Si el email existe, recibirás instrucciones.' });

    const token    = crypto.randomBytes(32).toString('hex');
    const hash     = crypto.createHash('sha256').update(token).digest('hex');
    const expires  = new Date(Date.now() + 60*60*1000); // 1 hour

    await db.query(
      `INSERT INTO password_resets (id,tenant_id,user_id,token_hash,expires_at) VALUES ($1,$2,$3,$4,$5)`,
      [uuidv4(), tenant.id, user.id, hash, expires]
    );

    const resetUrl = `${process.env.APP_URL||'http://localhost:3001'}/reset-password.html?token=${token}&tenant=${tenant_slug}`;
    await emailSvc.sendPasswordReset(user.email, user.first_name, resetUrl);

    res.json({ success:true, message:'Si el email existe, recibirás instrucciones en tu correo.' });
  } catch(e) {
    logger.error('Forgot password error:', e.message);
    res.json({ success:true, message:'Si el email existe, recibirás instrucciones.' });
  }
});

/* ── Reset password ── */
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword, tenant_slug } = req.body;
    if (!token || !newPassword)
      return res.status(400).json({ success:false, message:'Token y contraseña requeridos.' });

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const reset = await db.one(
      `SELECT pr.*,t.slug FROM password_resets pr
       JOIN tenants t ON pr.tenant_id=t.id
       WHERE pr.token_hash=$1 AND pr.used=false AND pr.expires_at > NOW()`,
      [hash]
    );
    if (!reset) return res.status(400).json({ success:false, message:'Token inválido o expirado.' });

    const newHash = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS||'12'));
    await db.transaction(async c => {
      await c.query('UPDATE users SET password_hash=$1,updated_at=NOW() WHERE id=$2', [newHash, reset.user_id]);
      await c.query('UPDATE password_resets SET used=true WHERE id=$1', [reset.id]);
      // Invalidate all sessions for this user
      await c.query('UPDATE active_sessions SET is_active=false WHERE user_id=$1', [reset.user_id]);
    });

    res.json({ success:true, message:'Contraseña restablecida correctamente. Ya puedes iniciar sesión.' });
  } catch(e) {
    res.status(500).json({ success:false, message:'Error al restablecer contraseña.' });
  }
});

/* ── Tenants list (public — for login dropdown) ── */
router.get('/tenants', async (req, res) => {
  try {
    const tenants = await db.all(
      "SELECT id,name,slug,plan FROM tenants WHERE status IN ('active','trial') ORDER BY name"
    );
    res.json({ success:true, data:tenants });
  } catch(e) {
    res.status(500).json({ success:false, message:'Error.' });
  }
});

module.exports = router;
