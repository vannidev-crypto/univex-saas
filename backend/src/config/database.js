/**
 * UniVex SaaS — PostgreSQL Database Layer v2.0
 * pg.Pool for connection reuse, parameterized queries, transactions.
 */
const { Pool } = require('pg');
const fs   = require('fs');
const path = require('path');
const logger = require('../utils/logger');

let pool;

function getPool() {
  if (!pool) throw new Error('DB not initialized. Call initDB() first.');
  return pool;
}

async function initDB() {
  pool = new Pool({
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME     || 'univex',
    user:     process.env.DB_USER     || 'univex_user',
    password: process.env.DB_PASSWORD || '',
    max:      parseInt(process.env.DB_POOL_MAX || '20'),
    idleTimeoutMillis:       30000,
    connectionTimeoutMillis: 5000,
    ssl: process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
      : false,
  });

  const client = await pool.connect();
  await client.query('SELECT 1');
  client.release();
  logger.info('✅ PostgreSQL connected');

  await runSchema();
  await seedIfEmpty();

  pool.on('error', err => logger.error('PG pool error:', err.message));
  return pool;
}

async function runSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  if (!fs.existsSync(schemaPath)) return;
  try {
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(sql);
    logger.info('📋 Schema ready');
  } catch (e) {
    if (!e.message.includes('already exists')) logger.warn('Schema:', e.message.substring(0,120));
  }
}

// ── Query helpers ──────────────────────────────────────
const db = {
  async query(sql, params=[]) {
    try { return await pool.query(sql, params); }
    catch(e) { logger.error(`DB Error: ${e.message} | SQL: ${sql.substring(0,100)}`); throw e; }
  },
  async one(sql, params=[]) { const r = await this.query(sql,params); return r.rows[0]||null; },
  async all(sql, params=[]) { const r = await this.query(sql,params); return r.rows; },
  async transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch(e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
  },
};

// ── Settings helpers ────────────────────────────────────
async function getSetting(tenantId, key, fallback='') {
  const r = await db.one('SELECT value FROM tenant_settings WHERE tenant_id=$1 AND key=$2',[tenantId,key]);
  return r ? r.value : fallback;
}
async function setSetting(tenantId, key, value) {
  await db.query(
    `INSERT INTO tenant_settings (tenant_id,key,value,updated_at) VALUES ($1,$2,$3,NOW())
     ON CONFLICT (tenant_id,key) DO UPDATE SET value=$3,updated_at=NOW()`,
    [tenantId, key, String(value)]
  );
}
async function getSettings(tenantId) {
  const rows = await db.all('SELECT key,value FROM tenant_settings WHERE tenant_id=$1',[tenantId]);
  const s = {}; rows.forEach(r => s[r.key]=r.value);
  if (!s.school_logo) s.school_logo = '';
  return s;
}
async function insertTenantSettings(tenantId, overrides={}) {
  const defaults = [
    ['school_name',            overrides.school_name   || 'Mi Universidad'],
    ['school_logo',            ''],
    ['school_motto',           'Excelencia e Innovación'],
    ['primary_color',          overrides.primary_color || '#1e40af'],
    ['secondary_color',        '#7c3aed'],
    ['accent_color',           '#f59e0b'],
    ['school_address',         ''],
    ['school_phone',           ''],
    ['school_email',           overrides.email         || ''],
    ['current_period',         '2024-A'],
    ['current_year',           '2024'],
    ['max_absences_percent',   '25'],
    ['extraordinary_min_score','6'],
    ['passing_score',          '6'],
  ];
  for (const [k,v] of defaults) await setSetting(tenantId,k,v);
}

// ── Seed ────────────────────────────────────────────────
async function seedIfEmpty() {
  const existing = await db.one('SELECT id FROM platform_admins LIMIT 1');
  if (existing) { logger.info('🌱 DB already seeded'); return; }

  const bcrypt = require('bcryptjs');
  const { v4: uuidv4 } = require('uuid');
  const R = parseInt(process.env.BCRYPT_ROUNDS||'12');

  await db.transaction(async c => {
    // Platform admin
    const ph = await bcrypt.hash('SuperAdmin@2024!', R);
    await c.query(
      `INSERT INTO platform_admins (username,email,password_hash,first_name,last_name)
       VALUES ($1,$2,$3,$4,$5)`,
      ['platform','platform@univex.io',ph,'Platform','Administrator']
    );

    // Two demo tenants
    const t1 = uuidv4(), t2 = uuidv4();
    const subEnd = new Date(Date.now()+365*24*3600*1000).toISOString();
    await c.query(
      `INSERT INTO tenants (id,name,slug,plan,status,owner_email,max_students,max_teachers,subscription_ends_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9),($10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [t1,'Universidad TechVex','techvex','professional','active','admin@techvex.edu',500,50,subEnd,
       t2,'Instituto de Innovación','innova','starter','active','admin@innova.edu',200,20,subEnd]
    );

    // Settings
    const settings = [
      [t1,'school_name','Universidad TechVex'],[t1,'school_logo',''],[t1,'school_motto','Excelencia e Innovación'],
      [t1,'primary_color','#1e40af'],[t1,'secondary_color','#7c3aed'],[t1,'accent_color','#f59e0b'],
      [t1,'school_email','contacto@techvex.edu'],[t1,'current_period','2024-A'],[t1,'current_year','2024'],
      [t1,'passing_score','6'],[t1,'max_absences_percent','25'],[t1,'extraordinary_min_score','6'],
      [t2,'school_name','Instituto de Innovación'],[t2,'school_logo',''],[t2,'school_motto','Innovando el futuro'],
      [t2,'primary_color','#065f46'],[t2,'secondary_color','#0891b2'],[t2,'accent_color','#f59e0b'],
      [t2,'school_email','contacto@innova.edu'],[t2,'current_period','2024-A'],[t2,'current_year','2024'],
      [t2,'passing_score','6'],[t2,'max_absences_percent','25'],[t2,'extraordinary_min_score','6'],
    ];
    for (const [tid,k,v] of settings) {
      await c.query(
        `INSERT INTO tenant_settings (tenant_id,key,value) VALUES ($1,$2,$3)
         ON CONFLICT (tenant_id,key) DO UPDATE SET value=$3`, [tid,k,v]
      );
    }

    await seedTenantData(c, t1, 'techvex', R, uuidv4, bcrypt);
    await seedTenantData(c, t2, 'innova',  R, uuidv4, bcrypt);
  });

  logger.info('');
  logger.info('  🎓 UniVex Seed Complete');
  logger.info('  platform          / SuperAdmin@2024!');
  logger.info('  superadmin_techvex / Admin@2024!  (tenant: techvex)');
  logger.info('  superadmin_innova  / Admin@2024!  (tenant: innova)');
  logger.info('  profesor_techvex   / Teacher@2024!');
  logger.info('  alumno_techvex     / Student@2024!');
}

async function seedTenantData(c, tenantId, slug, R, uuidv4, bcrypt) {
  const usersSpec = [
    {un:`superadmin_${slug}`,em:`super@${slug}.edu`,   pw:'Admin@2024!',   role:'superuser',  fn:'Super',  ln:'Admin'},
    {un:`director_${slug}`,  em:`dir@${slug}.edu`,     pw:'Director@2024!',role:'director',   fn:'Carlos', ln:'Mendoza'},
    {un:`profesor_${slug}`,  em:`prof@${slug}.edu`,    pw:'Teacher@2024!', role:'teacher',    fn:'María',  ln:'García'},
    {un:`alumno_${slug}`,    em:`alumno@${slug}.edu`,  pw:'Student@2024!', role:'student',    fn:'Juan',   ln:'Pérez'},
    {un:`alumno2_${slug}`,   em:`alumno2@${slug}.edu`, pw:'Student@2024!', role:'student',    fn:'Ana',    ln:'López'},
    {un:`admin_${slug}`,     em:`adminst@${slug}.edu`, pw:'Staff@2024!',   role:'admin_staff',fn:'Laura',  ln:'Torres'},
  ];
  const ids = {};
  for (const u of usersSpec) {
    const id = uuidv4(); ids[u.un] = id;
    const hash = await bcrypt.hash(u.pw, R);
    await c.query(
      `INSERT INTO users (id,tenant_id,username,email,password_hash,role,first_name,last_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id,tenantId,u.un,u.em,hash,u.role,u.fn,u.ln]
    );
  }

  const careerId = uuidv4();
  await c.query(
    `INSERT INTO careers (id,tenant_id,name,code,duration_semesters) VALUES ($1,$2,$3,$4,$5)`,
    [careerId,tenantId,'Ingeniería en Sistemas','ISC',8]
  );

  const subjects = [['Matemáticas I','MAT101',5,1],['Programación Básica','PRG101',5,1],['Inglés I','ING101',4,1]];
  const subIds = [];
  for (const [name,code,credits,semester] of subjects) {
    const id = uuidv4(); subIds.push(id);
    await c.query(
      `INSERT INTO subjects (id,tenant_id,career_id,name,code,credits,semester) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id,tenantId,careerId,name,code,credits,semester]
    );
  }

  const groupId = uuidv4();
  await c.query(
    `INSERT INTO groups (id,tenant_id,career_id,name,semester,school_year,period) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [groupId,tenantId,careerId,'ISC-101-A',1,'2024','2024-A']
  );

  const tid = ids[`profesor_${slug}`];
  for (const sid of subIds) {
    await c.query(
      `INSERT INTO teacher_assignments (id,tenant_id,teacher_id,subject_id,group_id,school_year,period)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [uuidv4(),tenantId,tid,sid,groupId,'2024','2024-A']
    );
  }

  const sid1 = ids[`alumno_${slug}`], sid2 = ids[`alumno2_${slug}`];
  for (const s of [sid1,sid2]) {
    await c.query(
      `INSERT INTO enrollments (id,tenant_id,student_id,group_id,school_year,period)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [uuidv4(),tenantId,s,groupId,'2024','2024-A']
    );
  }

  const matrix = [[8.5,9.0,7.5,8.0],[9.0,8.5,9.5,9.0],[4.5,5.0,5.5,4.0]];
  for (let i=0; i<subIds.length; i++) {
    const scores = matrix[i];
    const final  = +(scores.reduce((a,b)=>a+b,0)/4).toFixed(1);
    for (let p=1; p<=4; p++) {
      await c.query(
        `INSERT INTO grades (id,tenant_id,student_id,subject_id,teacher_id,group_id,
          school_year,period,partial,score,final_score,submitted_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())`,
        [uuidv4(),tenantId,sid1,subIds[i],tid,groupId,'2024','2024-A',p,scores[p-1],p===4?final:null]
      );
    }
  }

  for (let d=0; d<15; d++) {
    const dt = new Date(); dt.setDate(dt.getDate()-d);
    const ds = dt.toISOString().split('T')[0];
    const st = d===3||d===8?'absent':d===11?'late':'present';
    for (const sub of subIds.slice(0,2)) {
      await c.query(
        `INSERT INTO attendance (id,tenant_id,student_id,subject_id,teacher_id,group_id,date,status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
        [uuidv4(),tenantId,sid1,sub,tid,groupId,ds,st]
      );
    }
  }

  await c.query(
    `INSERT INTO conduct_reports (id,tenant_id,student_id,reported_by,type,severity,description,actions_taken,date,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [uuidv4(),tenantId,sid1,tid,'warning','low','Uso de teléfono en clase.','Llamada de atención.','2024-03-15','resolved']
  );
  await c.query(
    `INSERT INTO parent_citations (id,tenant_id,student_id,issued_by,reason,citation_date,citation_time,location,status,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [uuidv4(),tenantId,sid1,ids[`director_${slug}`],'Revisión académica.','2024-04-20','10:00','Dirección','pending','Traer ambos padres.']
  );
}

module.exports = { initDB, getPool, db, getSetting, setSetting, getSettings, insertTenantSettings };
