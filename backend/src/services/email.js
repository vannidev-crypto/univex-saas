/**
 * UniVex — Email Service (Nodemailer)
 * Supports SMTP (Gmail, SendGrid, Mailgun, etc.)
 */
const nodemailer = require('nodemailer');
const logger     = require('../utils/logger');

let transporter;

function getTransporter() {
  if (transporter) return transporter;
  if (process.env.EMAIL_HOST) {
    transporter = nodemailer.createTransport({
      host:   process.env.EMAIL_HOST,
      port:   parseInt(process.env.EMAIL_PORT || '587'),
      secure: process.env.EMAIL_SECURE === 'true',
      auth:   { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
  } else if (process.env.SENDGRID_API_KEY) {
    transporter = nodemailer.createTransport({
      service: 'SendGrid',
      auth: { user: 'apikey', pass: process.env.SENDGRID_API_KEY },
    });
  } else {
    // Dev: log to console only
    transporter = { sendMail: async (opts) => { logger.info(`[EMAIL-DEV] To:${opts.to} | Subject:${opts.subject}`); return { messageId:'dev' }; } };
  }
  return transporter;
}

const FROM = process.env.EMAIL_FROM || '"UniVex" <noreply@univex.io>';

async function send(to, subject, html, text) {
  try {
    const t = getTransporter();
    await t.sendMail({ from: FROM, to, subject, html, text: text || subject });
    logger.info(`Email sent to ${to}: ${subject}`);
  } catch(e) {
    logger.error(`Email error to ${to}: ${e.message}`);
    // Don't throw — email failure should not crash request
  }
}

// ── Templates ──────────────────────────────────────────────────────────────
function baseTemplate(content, schoolName = 'UniVex') {
  return `
<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
  body{font-family:'Segoe UI',Arial,sans-serif;background:#f0f4f8;margin:0;padding:0}
  .wrap{max-width:600px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.08)}
  .hdr{background:linear-gradient(135deg,#1e40af,#7c3aed);padding:32px;text-align:center}
  .hdr h1{color:#fff;margin:0;font-size:22px;font-weight:700}
  .body{padding:32px}
  .btn{display:inline-block;background:linear-gradient(135deg,#1e40af,#7c3aed);color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:700;margin:20px 0}
  .footer{background:#f8fafc;padding:20px 32px;font-size:12px;color:#94a3b8;text-align:center;border-top:1px solid #e2e8f0}
  p{color:#374151;line-height:1.6}
  .info-box{background:#f0f4ff;border-left:4px solid #6366f1;padding:16px;border-radius:0 8px 8px 0;margin:16px 0}
</style></head><body>
<div class="wrap">
  <div class="hdr"><h1>🎓 ${schoolName}</h1></div>
  <div class="body">${content}</div>
  <div class="footer">Este correo fue enviado automáticamente por UniVex SaaS. No responder a este email.</div>
</div></body></html>`;
}

module.exports = {
  async sendWelcome(to, firstName, loginUrl, username, schoolName) {
    const html = baseTemplate(`
      <h2>¡Bienvenido, ${firstName}!</h2>
      <p>Tu cuenta en <strong>${schoolName}</strong> ha sido creada exitosamente.</p>
      <div class="info-box">
        <p><strong>Usuario:</strong> ${username}</p>
        <p><strong>URL de acceso:</strong> <a href="${loginUrl}">${loginUrl}</a></p>
      </div>
      <p>Te recomendamos cambiar tu contraseña la primera vez que inicies sesión.</p>
      <a href="${loginUrl}" class="btn">Iniciar Sesión →</a>
    `, schoolName);
    await send(to, `Bienvenido a ${schoolName} — UniVex`, html);
  },

  async sendPasswordReset(to, firstName, resetUrl) {
    const html = baseTemplate(`
      <h2>Restablecer contraseña</h2>
      <p>Hola <strong>${firstName}</strong>, recibimos una solicitud para restablecer tu contraseña.</p>
      <p>Haz clic en el botón para crear una nueva contraseña. Este enlace expira en <strong>1 hora</strong>.</p>
      <a href="${resetUrl}" class="btn">Restablecer Contraseña →</a>
      <p style="color:#94a3b8;font-size:13px;margin-top:24px">Si no solicitaste esto, ignora este correo. Tu contraseña no cambiará.</p>
    `);
    await send(to, 'Restablecer contraseña — UniVex', html);
  },

  async sendCitationAlert(to, studentName, reason, date, time, location, schoolName) {
    const html = baseTemplate(`
      <h2>📬 Citatorio a Padres de Familia</h2>
      <p>Se ha generado un citatorio para el alumno <strong>${studentName}</strong>.</p>
      <div class="info-box">
        <p><strong>Motivo:</strong> ${reason}</p>
        <p><strong>Fecha:</strong> ${date}${time ? ' a las ' + time : ''}</p>
        ${location ? `<p><strong>Lugar:</strong> ${location}</p>` : ''}
      </div>
      <p>Por favor, presentarse en la fecha y hora indicadas.</p>
    `, schoolName);
    await send(to, `Citatorio — ${studentName} — ${schoolName}`, html);
  },

  async sendConductAlert(to, studentName, type, description, schoolName) {
    const html = baseTemplate(`
      <h2>⚠️ Reporte de Conducta</h2>
      <p>Se ha registrado un reporte de conducta para <strong>${studentName}</strong>.</p>
      <div class="info-box">
        <p><strong>Tipo:</strong> ${type}</p>
        <p><strong>Descripción:</strong> ${description}</p>
      </div>
    `, schoolName);
    await send(to, `Reporte de conducta — ${studentName} — ${schoolName}`, html);
  },

  async sendTrialExpiring(to, adminName, daysLeft, schoolName, upgradeUrl) {
    const html = baseTemplate(`
      <h2>⏳ Tu período de prueba está por vencer</h2>
      <p>Hola <strong>${adminName}</strong>, tu período de prueba de <strong>${schoolName}</strong> vence en <strong>${daysLeft} día(s)</strong>.</p>
      <p>Para continuar usando UniVex sin interrupciones, activa tu suscripción.</p>
      <a href="${upgradeUrl}" class="btn">Activar Suscripción →</a>
    `, schoolName);
    await send(to, `Tu trial vence en ${daysLeft} día(s) — ${schoolName}`, html);
  },

  async sendSubscriptionExpiring(to, adminName, daysLeft, schoolName, renewUrl) {
    const html = baseTemplate(`
      <h2>💳 Tu suscripción está por vencer</h2>
      <p>Hola <strong>${adminName}</strong>, la suscripción de <strong>${schoolName}</strong> vence en <strong>${daysLeft} día(s)</strong>.</p>
      <a href="${renewUrl}" class="btn">Renovar Suscripción →</a>
    `, schoolName);
    await send(to, `Suscripción vence en ${daysLeft} día(s) — ${schoolName}`, html);
  },

  async sendTenantCreated(to, adminName, tenantName, slug, username, loginUrl) {
    const html = baseTemplate(`
      <h2>🎉 ¡Tu institución está lista!</h2>
      <p>Hola <strong>${adminName}</strong>, <strong>${tenantName}</strong> ha sido registrada en UniVex.</p>
      <div class="info-box">
        <p><strong>Identificador:</strong> ${slug}</p>
        <p><strong>Usuario admin:</strong> ${username}</p>
        <p><strong>URL de acceso:</strong> <a href="${loginUrl}">${loginUrl}</a></p>
      </div>
      <p>Tienes <strong>14 días de prueba gratuita</strong> para explorar todas las funciones.</p>
      <a href="${loginUrl}" class="btn">Comenzar ahora →</a>
    `);
    await send(to, `¡Bienvenido a UniVex! — ${tenantName}`, html);
  },
};
