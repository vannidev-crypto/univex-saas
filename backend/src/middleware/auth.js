/**
 * UniVex — Auth Middleware v2.0 (PostgreSQL)
 * Three token types: tenant user, platform admin, refresh
 */
const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../config/database');
const logger = require('../utils/logger');

const JWT_SECRET          = process.env.JWT_SECRET          || 'CHANGE_ME_jwt_secret_min32chars';
const JWT_REFRESH_SECRET  = process.env.JWT_REFRESH_SECRET  || 'CHANGE_ME_refresh_secret_min32chars';
const JWT_PLATFORM_SECRET = process.env.JWT_PLATFORM_SECRET || 'CHANGE_ME_platform_secret_min32chars';

function generateTokens(user) {
  const payload = {
    id: user.id, username: user.username, role: user.role,
    email: user.email, tenant_id: user.tenant_id, type: 'tenant',
  };
  const accessToken  = jwt.sign(payload, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN||'8h', issuer:'univex', audience:'client' });
  const refreshToken = jwt.sign({ id:user.id, tenant_id:user.tenant_id, type:'refresh' }, JWT_REFRESH_SECRET, { expiresIn:'7d' });
  return { accessToken, refreshToken };
}

function generatePlatformToken(admin) {
  const payload = { id:admin.id, username:admin.username, role:'platform_admin', type:'platform' };
  const accessToken  = jwt.sign(payload, JWT_PLATFORM_SECRET, { expiresIn:'12h', issuer:'univex', audience:'platform' });
  const refreshToken = jwt.sign({ id:admin.id, type:'platform_refresh' }, JWT_PLATFORM_SECRET, { expiresIn:'7d' });
  return { accessToken, refreshToken };
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer '))
      return res.status(401).json({ success:false, message:'Token de acceso requerido.' });

    const token = authHeader.substring(7);

    // Try platform token first
    try {
      const decoded = jwt.verify(token, JWT_PLATFORM_SECRET, { issuer:'univex', audience:'platform' });
      if (decoded.type === 'platform') {
        const admin = await db.one('SELECT id,username,is_active FROM platform_admins WHERE id=$1', [decoded.id]);
        if (!admin || !admin.is_active)
          return res.status(401).json({ success:false, message:'Administrador de plataforma no encontrado.' });

        req.user  = { ...decoded, is_platform_admin: true };
        req.token = token;

        // Platform admin can target a specific tenant via header
        const targetTenantId = req.headers['x-target-tenant'];
        if (targetTenantId) {
          const tenant = await db.one('SELECT id,name,slug,status FROM tenants WHERE id=$1', [targetTenantId]);
          if (tenant) { req.tenant_id = tenant.id; req.tenant = tenant; }
        }
        return next();
      }
    } catch (_) { /* not a platform token */ }

    // Tenant user token
    const decoded = jwt.verify(token, JWT_SECRET, { issuer:'univex', audience:'client' });
    if (decoded.type !== 'tenant')
      return res.status(401).json({ success:false, message:'Token inválido.' });

    // Verify user still exists and is active
    const user = await db.one(
      'SELECT id,tenant_id,username,role,is_active FROM users WHERE id=$1 AND tenant_id=$2',
      [decoded.id, decoded.tenant_id]
    );
    if (!user || !user.is_active)
      return res.status(401).json({ success:false, message:'Usuario inactivo o no encontrado.' });

    // Verify tenant is active
    const tenant = await db.one('SELECT id,name,slug,status FROM tenants WHERE id=$1', [decoded.tenant_id]);
    if (!tenant || tenant.status !== 'active')
      return res.status(403).json({ success:false, message:'Institución inactiva o suspendida.' });

    // Update session last_activity (non-blocking)
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    db.query(
      'UPDATE active_sessions SET last_activity=NOW() WHERE token_hash=$1 AND is_active=true',
      [tokenHash]
    ).catch(()=>{});

    req.user      = decoded;
    req.token     = token;
    req.tenant_id = decoded.tenant_id;
    req.tenant    = tenant;
    next();
  } catch(e) {
    if (e.name === 'TokenExpiredError')
      return res.status(401).json({ success:false, message:'Token expirado.', expired:true });
    return res.status(401).json({ success:false, message:'Token inválido.' });
  }
}

function platformOnly(req, res, next) {
  if (!req.user?.is_platform_admin)
    return res.status(403).json({ success:false, message:'Solo administradores de plataforma.' });
  next();
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ success:false, message:'No autenticado.' });
    if (req.user.is_platform_admin) return next();
    if (!roles.includes(req.user.role))
      return res.status(403).json({ success:false, message:`Rol insuficiente. Requerido: ${roles.join(', ')}.` });
    next();
  };
}

function requireTenant(req, res, next) {
  if (!req.tenant_id)
    return res.status(400).json({ success:false, message:'Institución no identificada.' });
  next();
}

function auditLog(action, entity) {
  return (req, res, next) => {
    const orig = res.json.bind(res);
    res.json = function(data) {
      if (data?.success !== false && req.user && req.tenant_id) {
        db.query(
          `INSERT INTO audit_log (id,tenant_id,user_id,action,entity,entity_id,details,ip_address,user_agent)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [uuidv4(), req.tenant_id, req.user.id, action, entity,
           data?.data?.id || req.params?.id || null,
           JSON.stringify({method:req.method,body:req.body}).substring(0,400),
           req.ip, (req.headers['user-agent']||'').substring(0,150)]
        ).catch(()=>{});
      }
      return orig(data);
    };
    next();
  };
}

module.exports = { authenticate, authorize, platformOnly, requireTenant, auditLog, generateTokens, generatePlatformToken };
