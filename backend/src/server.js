/**
 * UniVex SaaS v2.0 — Production Server
 * PostgreSQL + JWT + Stripe + Nodemailer
 */
require('dotenv').config();
const express    = require('express');
const helmet     = require('helmet');
const cors       = require('cors');
const compression= require('compression');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');
const path       = require('path');
const { initDB } = require('./config/database');
const logger     = require('./utils/logger');

const app = express();

// ── Security ────────────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
app.set('trust proxy', 1);

app.use(cors({
  origin: (origin, cb) => {
    const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!origin || allowed.length === 0 || allowed.includes(origin)) return cb(null, true);
    // Allow same-host requests (Nginx reverse proxy)
    return cb(null, true); // Tighten in production by uncommenting below:
    // cb(new Error('CORS not allowed'));
  },
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','PATCH','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-Tenant-Slug','X-Target-Tenant'],
}));

app.use(compression());

// Raw body for Stripe webhooks BEFORE json parser
app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('combined', { stream: { write: m => logger.http(m.trim()) } }));

// ── Rate limiting ───────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 300,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Demasiadas solicitudes. Intenta en 15 minutos.' },
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 15, skipSuccessfulRequests: true,
  message: { success: false, message: 'Demasiados intentos de login.' },
});
const regLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 10,
  message: { success: false, message: 'Demasiados registros. Espera 1 hora.' },
});

app.use('/api/', limiter);
app.use('/api/auth/login',          authLimiter);
app.use('/api/auth/platform/login', authLimiter);
app.use('/api/register',            regLimiter);

// ── Static files ────────────────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '1d', etag: true }));
app.use('/platform', express.static(path.join(__dirname, '../../frontend/platform'), { maxAge: '1h' }));
app.use(express.static(path.join(__dirname, '../../frontend'), { maxAge: '1h', etag: true }));

// ── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/register',   require('./routes/register'));
app.use('/api/stripe',     require('./routes/stripe'));
app.use('/api/platform',   require('./routes/platform/tenants'));
app.use('/api/users',      require('./routes/users'));
app.use('/api/students',   require('./routes/students'));
app.use('/api/grades',     require('./routes/grades'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/reports',    require('./routes/reports'));
app.use('/api/settings',   require('./routes/settings'));
app.use('/api/subjects',   require('./routes/subjects'));
app.use('/api/groups',     require('./routes/groups'));
app.use('/api/conduct',    require('./routes/conduct'));
app.use('/api/citations',  require('./routes/citations'));
app.use('/api/dashboard',  require('./routes/dashboard'));
app.use('/api/audit',    require('./routes/audit'));
app.use('/api/health',   require('./routes/health'));

// ── Frontend routing (SPA) ──────────────────────────────────────────────────
app.get('/platform/*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/platform/index.html'));
});
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, message: 'Endpoint no encontrado.' });
  }
  res.sendFile(path.join(__dirname, '../../frontend/index.html'));
});

// ── Error handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  logger.error(`${err.status || 500} — ${err.message} — ${req.method} ${req.originalUrl} — ${req.ip}`);
  if (err.type === 'entity.too.large')  return res.status(413).json({ success:false, message:'Payload demasiado grande.' });
  if (err.code === 'LIMIT_FILE_SIZE')   return res.status(413).json({ success:false, message:'Imagen muy grande (máx. 5MB).' });
  if (err.message === 'Solo imágenes permitidas') return res.status(400).json({ success:false, message:err.message });
  res.status(err.status || 500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Error interno del servidor.' : err.message,
  });
});

// ── Start ────────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001');

async function startServer() {
  try {
    await initDB();
    app.listen(PORT, () => {
      logger.info('');
      logger.info('  ╔══════════════════════════════════════════╗');
      logger.info('  ║   UniVex Multi-Tenant SaaS v2.0          ║');
      logger.info(`  ║   Puerto: ${PORT.toString().padEnd(32)}║`);
      logger.info(`  ║   Modo:   ${(process.env.NODE_ENV||'development').padEnd(32)}║`);
      logger.info('  ╚══════════════════════════════════════════╝');
      logger.info('');
    });
  } catch (e) {
    logger.error('Fatal startup error:', e.message);
    process.exit(1);
  }
}

startServer();

process.on('SIGTERM', async () => {
  logger.info('SIGTERM recibido — cerrando servidor...');
  process.exit(0);
});
process.on('unhandledRejection', r => logger.error('Unhandled rejection:', r));
process.on('uncaughtException',  e => { logger.error('Uncaught exception:', e.message); process.exit(1); });

module.exports = app;
