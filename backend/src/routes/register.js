const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { db, insertTenantSettings } = require('../config/database');
const emailSvc = require('../services/email');
const logger   = require('../utils/logger');
const { v4: uuid } = require('uuid');

router.post('/', async (req, res) => {
  try {
    const { schoolName, slug, plan, adminFirstName, adminLastName, adminEmail, adminPassword, primaryColor } = req.body;
    if (!schoolName||!slug||!adminFirstName||!adminLastName||!adminEmail||!adminPassword)
      return res.status(400).json({ success:false, message:'Campos requeridos: schoolName, slug, adminFirstName, adminLastName, adminEmail, adminPassword.' });

    if (!/^[a-z0-9-]{3,30}$/.test(slug))
      return res.status(400).json({ success:false, message:'El slug debe tener 3-30 chars: letras minúsculas, números y guiones.' });

    if (adminPassword.length < 8 || !/(?=.*[A-Z])(?=.*[a-z])(?=.*\d)/.test(adminPassword))
      return res.status(400).json({ success:false, message:'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.' });

    const existingSlug = await db.one('SELECT id FROM tenants WHERE slug=$1', [slug]);
    if (existingSlug) return res.status(409).json({ success:false, message:`El identificador "${slug}" ya está en uso. Elige otro.` });

    const selectedPlan = ['starter','professional','enterprise'].includes(plan) ? plan : 'professional';
    const planLimits   = { starter:{students:100,teachers:10}, professional:{students:500,teachers:50}, enterprise:{students:5000,teachers:500} };
    const limits       = planLimits[selectedPlan];
    const trialEnds    = new Date(Date.now()+14*24*3600*1000).toISOString();

    const tenantId = uuidv4();
    const adminId  = uuidv4();
    const username = adminEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g,'_').substring(0,25)+'_su';

    await db.transaction(async c => {
      await c.query(
        `INSERT INTO tenants (id,name,slug,plan,status,owner_email,max_students,max_teachers,trial_ends_at)
         VALUES ($1,$2,$3,$4,'trial',$5,$6,$7,$8)`,
        [tenantId,schoolName,slug,selectedPlan,adminEmail,limits.students,limits.teachers,trialEnds]
      );
      await insertTenantSettings(tenantId, { school_name:schoolName, email:adminEmail, primary_color:primaryColor||'#1e40af' });

      const hash = await bcrypt.hash(adminPassword, parseInt(process.env.BCRYPT_ROUNDS||'12'));
      await c.query(
        `INSERT INTO users (id,tenant_id,username,email,password_hash,role,first_name,last_name)
         VALUES ($1,$2,$3,$4,$5,'superuser',$6,$7)`,
        [adminId,tenantId,username,adminEmail,hash,adminFirstName,adminLastName]
      );
      await c.query(
        `INSERT INTO platform_audit (id,admin_id,action,tenant_id,details,ip_address)
         VALUES ($1,'self-registration','SELF_REGISTER',$2,$3,$4)`,
        [uuidv4(),tenantId,`Self-registration: ${schoolName} (${slug})`,req.ip]
      );
    });

    const appUrl  = process.env.APP_URL || 'http://localhost:3001';
    const loginUrl = `${appUrl}/?tenant=${slug}`;

    // Send welcome email (non-blocking)
    emailSvc.sendTenantCreated(adminEmail, adminFirstName, schoolName, slug, username, loginUrl);

    logger.info(`New institution registered: ${schoolName} (${slug})`);
    res.status(201).json({
      success: true,
      message: '¡Institución registrada! Tienes 14 días de prueba gratuita.',
      data: {
        tenant:  { id:tenantId, name:schoolName, slug, plan:selectedPlan, status:'trial', trialEndsAt:trialEnds, loginUrl },
        admin:   { username, email:adminEmail, role:'superuser' },
        nextSteps: ['Inicia sesión con tus credenciales','Personaliza logo y colores','Crea grupos y materias','Registra profesores y alumnos'],
      },
    });
  } catch(e) {
    logger.error('Registration error:', e.message);
    res.status(500).json({ success:false, message:'Error al registrar institución. Intenta de nuevo.' });
  }
});

router.get('/check-slug/:slug', async (req, res) => {
  const { slug } = req.params;
  if (!/^[a-z0-9-]{3,30}$/.test(slug))
    return res.json({ available:false, message:'Formato inválido.' });
  const exists = await db.one('SELECT id FROM tenants WHERE slug=$1', [slug]);
  res.json({ available:!exists, message: exists ? 'Identificador no disponible.' : '¡Disponible!' });
});

module.exports = router;
