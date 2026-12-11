-- ═══════════════════════════════════════════════════════
-- UniVex SaaS — PostgreSQL Schema v2.0
-- Run: psql -U postgres -d univex -f schema.sql
-- ═══════════════════════════════════════════════════════

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- for fast text search

-- ─────────────────────────────────────────────
-- PLATFORM LEVEL (no tenant_id)
-- ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS platform_admins (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  username      VARCHAR(50) UNIQUE NOT NULL,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT        NOT NULL,
  first_name    VARCHAR(100) NOT NULL DEFAULT '',
  last_name     VARCHAR(100) NOT NULL DEFAULT '',
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenants (
  id                    UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                  VARCHAR(200) NOT NULL,
  slug                  VARCHAR(50)  UNIQUE NOT NULL,
  plan                  VARCHAR(20)  NOT NULL DEFAULT 'professional'
                          CHECK(plan IN ('trial','starter','professional','enterprise')),
  status                VARCHAR(20)  NOT NULL DEFAULT 'trial'
                          CHECK(status IN ('trial','active','suspended','deleted')),
  owner_email           VARCHAR(255) NOT NULL,
  max_students          INTEGER      NOT NULL DEFAULT 500,
  max_teachers          INTEGER      NOT NULL DEFAULT 50,
  trial_ends_at         TIMESTAMPTZ,
  subscription_ends_at  TIMESTAMPTZ,
  stripe_customer_id    VARCHAR(100),
  stripe_subscription_id VARCHAR(100),
  custom_domain         VARCHAR(255),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_tenants_slug   ON tenants(slug);
CREATE INDEX idx_tenants_status ON tenants(status);

CREATE TABLE IF NOT EXISTS platform_audit (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id   VARCHAR(100) NOT NULL,   -- platform admin id or 'self-registration'
  action     VARCHAR(100) NOT NULL,
  tenant_id  UUID         REFERENCES tenants(id) ON DELETE SET NULL,
  details    TEXT,
  ip_address VARCHAR(45),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_paudit_tenant ON platform_audit(tenant_id);
CREATE INDEX idx_paudit_created ON platform_audit(created_at DESC);

-- ─────────────────────────────────────────────
-- TENANT SETTINGS (key-value per tenant)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_settings (
  id         BIGSERIAL    PRIMARY KEY,
  tenant_id  UUID         NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key        VARCHAR(100) NOT NULL,
  value      TEXT         NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, key)
);
CREATE INDEX idx_tsettings_tenant ON tenant_settings(tenant_id);

-- ─────────────────────────────────────────────
-- TENANT USERS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  username      VARCHAR(50) NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash TEXT        NOT NULL,
  role          VARCHAR(20) NOT NULL
                  CHECK(role IN ('superuser','director','teacher','student','admin_staff')),
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100) NOT NULL,
  phone         VARCHAR(20),
  avatar        VARCHAR(500),
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Slug-scoped uniqueness (username and email unique per tenant)
  UNIQUE(tenant_id, username),
  UNIQUE(tenant_id, email)
);
CREATE INDEX idx_users_tenant      ON users(tenant_id);
CREATE INDEX idx_users_role        ON users(tenant_id, role);
CREATE INDEX idx_users_active      ON users(tenant_id, is_active);
CREATE INDEX idx_users_search      ON users USING GIN(
  (first_name || ' ' || last_name || ' ' || username || ' ' || email) gin_trgm_ops
);

-- ─────────────────────────────────────────────
-- ACADEMIC STRUCTURE
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS careers (
  id                   UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id            UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name                 VARCHAR(200) NOT NULL,
  code                 VARCHAR(20)  NOT NULL,
  description          TEXT,
  duration_semesters   INTEGER      NOT NULL DEFAULT 8,
  is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, code)
);
CREATE INDEX idx_careers_tenant ON careers(tenant_id);

CREATE TABLE IF NOT EXISTS subjects (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  career_id   UUID        REFERENCES careers(id) ON DELETE SET NULL,
  name        VARCHAR(200) NOT NULL,
  code        VARCHAR(20)  NOT NULL,
  credits     INTEGER      NOT NULL DEFAULT 5,
  semester    INTEGER      NOT NULL CHECK(semester BETWEEN 1 AND 12),
  description TEXT,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, code)
);
CREATE INDEX idx_subjects_tenant  ON subjects(tenant_id);
CREATE INDEX idx_subjects_career  ON subjects(career_id);

CREATE TABLE IF NOT EXISTS groups (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  career_id   UUID        REFERENCES careers(id) ON DELETE SET NULL,
  name        VARCHAR(100) NOT NULL,
  semester    INTEGER      NOT NULL,
  school_year VARCHAR(10)  NOT NULL,
  period      VARCHAR(20)  NOT NULL,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_groups_tenant ON groups(tenant_id);

CREATE TABLE IF NOT EXISTS teacher_assignments (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  teacher_id  UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id  UUID        NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  group_id    UUID        NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  school_year VARCHAR(10)  NOT NULL,
  period      VARCHAR(20)  NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, teacher_id, subject_id, group_id, school_year, period)
);
CREATE INDEX idx_assign_teacher ON teacher_assignments(teacher_id);
CREATE INDEX idx_assign_group   ON teacher_assignments(group_id);

CREATE TABLE IF NOT EXISTS enrollments (
  id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id        UUID        NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  school_year     VARCHAR(10)  NOT NULL,
  period          VARCHAR(20)  NOT NULL,
  enrollment_date TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  status          VARCHAR(20)  NOT NULL DEFAULT 'active'
                    CHECK(status IN ('active','inactive','graduated','suspended')),
  UNIQUE(tenant_id, student_id, group_id, school_year, period)
);
CREATE INDEX idx_enroll_student ON enrollments(student_id);
CREATE INDEX idx_enroll_group   ON enrollments(group_id);

-- ─────────────────────────────────────────────
-- GRADES
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS grades (
  id                 UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id          UUID         NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id         UUID         NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id           UUID         NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  school_year        VARCHAR(10)  NOT NULL,
  period             VARCHAR(20)  NOT NULL,
  partial            SMALLINT     NOT NULL CHECK(partial BETWEEN 1 AND 4),
  score              NUMERIC(4,1) CHECK(score >= 0 AND score <= 10),
  final_score        NUMERIC(4,1),
  is_extraordinary   BOOLEAN      NOT NULL DEFAULT FALSE,
  extraordinary_score NUMERIC(4,1),
  comments           TEXT,
  submitted_at       TIMESTAMPTZ,
  validated_by       UUID         REFERENCES users(id) ON DELETE SET NULL,
  validated_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, student_id, subject_id, group_id, school_year, period, partial)
);
CREATE INDEX idx_grades_tenant    ON grades(tenant_id);
CREATE INDEX idx_grades_student   ON grades(tenant_id, student_id);
CREATE INDEX idx_grades_subject   ON grades(tenant_id, subject_id);
CREATE INDEX idx_grades_group     ON grades(tenant_id, group_id);

-- Auto-calculate final grade trigger
CREATE OR REPLACE FUNCTION recalc_final_grade()
RETURNS TRIGGER AS $$
DECLARE
  avg_score NUMERIC(4,1);
  part_count INTEGER;
BEGIN
  SELECT COUNT(*), AVG(score)
  INTO part_count, avg_score
  FROM grades
  WHERE tenant_id  = NEW.tenant_id
    AND student_id = NEW.student_id
    AND subject_id = NEW.subject_id
    AND group_id   = NEW.group_id
    AND school_year = NEW.school_year
    AND period     = NEW.period
    AND is_extraordinary = FALSE
    AND score IS NOT NULL;

  IF part_count = 4 THEN
    UPDATE grades
    SET final_score = ROUND(avg_score, 1),
        updated_at  = NOW()
    WHERE tenant_id  = NEW.tenant_id
      AND student_id = NEW.student_id
      AND subject_id = NEW.subject_id
      AND group_id   = NEW.group_id
      AND school_year = NEW.school_year
      AND period     = NEW.period
      AND is_extraordinary = FALSE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_recalc_final
AFTER INSERT OR UPDATE OF score ON grades
FOR EACH ROW EXECUTE FUNCTION recalc_final_grade();

-- ─────────────────────────────────────────────
-- ATTENDANCE
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS attendance (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id    UUID        NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id      UUID        NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  date          DATE        NOT NULL,
  status        VARCHAR(20) NOT NULL
                  CHECK(status IN ('present','absent','late','justified')),
  justification TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, student_id, subject_id, date)
);
CREATE INDEX idx_attend_tenant  ON attendance(tenant_id);
CREATE INDEX idx_attend_student ON attendance(tenant_id, student_id);
CREATE INDEX idx_attend_date    ON attendance(tenant_id, date);

-- ─────────────────────────────────────────────
-- CONDUCT & CITATIONS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS conduct_reports (
  id             UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_by    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type           VARCHAR(20) NOT NULL
                   CHECK(type IN ('warning','suspension','expulsion','commendation','note')),
  severity       VARCHAR(10) NOT NULL DEFAULT 'low'
                   CHECK(severity IN ('low','medium','high','critical')),
  description    TEXT        NOT NULL,
  actions_taken  TEXT,
  date           DATE        NOT NULL,
  status         VARCHAR(20) NOT NULL DEFAULT 'open'
                   CHECK(status IN ('open','resolved','pending')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_conduct_tenant  ON conduct_reports(tenant_id);
CREATE INDEX idx_conduct_student ON conduct_reports(tenant_id, student_id);

CREATE TABLE IF NOT EXISTS parent_citations (
  id             UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  issued_by      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason         TEXT        NOT NULL,
  citation_date  DATE        NOT NULL,
  citation_time  TIME,
  location       VARCHAR(200),
  status         VARCHAR(20) NOT NULL DEFAULT 'pending'
                   CHECK(status IN ('pending','attended','missed','rescheduled')),
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_citations_tenant  ON parent_citations(tenant_id);
CREATE INDEX idx_citations_student ON parent_citations(tenant_id, student_id);

-- ─────────────────────────────────────────────
-- SESSIONS, AUDIT, NOTIFICATIONS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS active_sessions (
  id             UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id        UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash     VARCHAR(64) NOT NULL,
  ip_address     VARCHAR(45),
  user_agent     VARCHAR(300),
  is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_activity  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_tenant    ON active_sessions(tenant_id);
CREATE INDEX idx_sessions_user      ON active_sessions(user_id);
CREATE INDEX idx_sessions_hash      ON active_sessions(token_hash);
CREATE INDEX idx_sessions_activity  ON active_sessions(last_activity DESC);

CREATE TABLE IF NOT EXISTS audit_log (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id    UUID        REFERENCES users(id) ON DELETE SET NULL,
  action     VARCHAR(50) NOT NULL,
  entity     VARCHAR(50) NOT NULL,
  entity_id  UUID,
  details    TEXT,
  ip_address VARCHAR(45),
  user_agent VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_tenant  ON audit_log(tenant_id);
CREATE INDEX idx_audit_user    ON audit_log(tenant_id, user_id);
CREATE INDEX idx_audit_created ON audit_log(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  message    TEXT         NOT NULL,
  type       VARCHAR(20)  NOT NULL DEFAULT 'info'
               CHECK(type IN ('info','warning','success','error')),
  is_read    BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_notif_user ON notifications(tenant_id, user_id, is_read);

CREATE TABLE IF NOT EXISTS file_uploads (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  uploaded_by   UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(255) NOT NULL,
  file_type     VARCHAR(100) NOT NULL,
  file_size     INTEGER,
  category      VARCHAR(50)  NOT NULL DEFAULT 'general',
  related_id    UUID,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_uploads_tenant ON file_uploads(tenant_id);

-- ─────────────────────────────────────────────
-- PASSWORD RESET TOKENS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS password_resets (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used       BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_pwreset_token ON password_resets(token_hash);

-- ─────────────────────────────────────────────
-- CLEANUP: auto-delete old sessions (run with pg_cron in production)
-- CREATE EXTENSION pg_cron;
-- SELECT cron.schedule('0 */6 * * *', $$DELETE FROM active_sessions WHERE last_activity < NOW() - INTERVAL '24 hours'$$);
-- SELECT cron.schedule('0 0 * * *', $$DELETE FROM audit_log WHERE created_at < NOW() - INTERVAL '365 days'$$);
-- ─────────────────────────────────────────────

-- Useful views
CREATE OR REPLACE VIEW v_active_sessions AS
  SELECT s.*, u.username, u.role, u.first_name, u.last_name, t.name AS tenant_name, t.slug AS tenant_slug
  FROM active_sessions s
  JOIN users u ON s.user_id = u.id
  JOIN tenants t ON s.tenant_id = t.id
  WHERE s.is_active = TRUE AND s.last_activity > NOW() - INTERVAL '30 minutes';

CREATE OR REPLACE VIEW v_tenant_stats AS
  SELECT
    t.id, t.name, t.slug, t.plan, t.status,
    COUNT(DISTINCT CASE WHEN u.role = 'student' AND u.is_active THEN u.id END) AS students,
    COUNT(DISTINCT CASE WHEN u.role = 'teacher' AND u.is_active THEN u.id END) AS teachers,
    COUNT(DISTINCT g.id) AS groups_count,
    COUNT(DISTINCT gr.id) AS grades_count
  FROM tenants t
  LEFT JOIN users u ON t.id = u.tenant_id
  LEFT JOIN groups g ON t.id = g.tenant_id AND g.is_active
  LEFT JOIN grades gr ON t.id = gr.tenant_id
  GROUP BY t.id;
