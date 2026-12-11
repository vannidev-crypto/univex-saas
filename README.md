<div align="center">

# 🎓 UniVex SaaS

**Multi-Tenant University Management Platform**

[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://postgresql.org)
[![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)](https://expressjs.com)
[![Stripe](https://img.shields.io/badge/Stripe-Billing-635BFF?logo=stripe&logoColor=white)](https://stripe.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Built with ❤️ by **[vxnniDev](https://github.com/vxnnidev)**

</div>

---

## 🌐 What is UniVex?

UniVex is a **production-ready SaaS platform** that allows educational institutions to manage their entire academic operations from a single, multi-tenant system.

Each institution gets its own isolated environment: students, teachers, grades, attendance, conduct reports, parent citations, and branding — all completely separated from other institutions on the same platform.

**Think:** Shopify, but for universities.

---

## ✨ Features

### 🏫 For Educational Institutions
- **Multi-role access** — Superadmin, Director, Teacher, Student, Admin Staff
- **Academic management** — Grades (4 partials + auto-calculated final), attendance, conduct reports, parent citations
- **Rankings & Extraordinary** — Automatic detection of students below passing score
- **Groups & Enrollments** — Career-based groups with student enrollment
- **Custom branding** — Logo, colors, motto per institution (isolated)
- **Reports** — Academic performance and attendance reports
- **Full audit log** — Every action tracked with IP and timestamp

### 🛡️ Platform Admin (God Mode)
- **Global dashboard** — MRR, ARR, active sessions, KPIs across all institutions
- **Tenant management** — Create, suspend, activate, delete institutions
- **Impersonation** — Access any institution as superadmin (audited)
- **Subscription management** — Plan changes, renewal dates, billing overview
- **Real-time sessions** — See all connected users across all institutions
- **Platform audit log** — Full history of platform-level actions

### 💳 Billing (Stripe)
- Checkout sessions for plan upgrades
- Customer portal for self-service billing
- Webhook handler for subscription lifecycle events
- Automatic plan limits enforcement

### 📧 Email Notifications (Nodemailer)
- Welcome email on registration
- Password reset with secure token
- Citation and conduct alerts
- Trial / subscription expiration warnings

---

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 20 LTS |
| Framework | Express 4 |
| Database | PostgreSQL 16 + pg pool |
| Auth | JWT triple (tenant / platform / refresh) |
| Passwords | BCrypt 12 rounds |
| Email | Nodemailer (SMTP / SendGrid) |
| Payments | Stripe |
| Frontend | HTML5 + Tailwind CSS CDN + Vanilla JS |
| 3D / Animation | Three.js r128 + Anime.js 3.2 |
| Process manager | PM2 cluster |
| Reverse proxy | Nginx + Let's Encrypt SSL |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 16+

```bash
# 1. Clone the repo
git clone https://github.com/vxnnidev/univex-saas.git
cd univex-saas

# 2. Configure environment
cd backend
cp .env.example .env
# Edit .env with your DB credentials and JWT secrets (see .env.example)

# 3. Create the database
createdb univex
psql univex -c "CREATE USER univex_user WITH PASSWORD 'your_password';"
psql univex -c "GRANT ALL PRIVILEGES ON DATABASE univex TO univex_user;"

# 4. Install and run
npm install
node src/server.js

# App running at: http://localhost:3001
```

The database schema and seed data are applied automatically on first run.

---

## 👥 Demo Accounts

### Platform Admin
| URL | Username | Password |
|-----|----------|----------|
| `/platform` | `platform` | `SuperAdmin@2024!` |

### Universidad TechVex (`?tenant=techvex`)
| Role | Username | Password |
|------|----------|----------|
| Superadmin | `superadmin_techvex` | `Admin@2024!` |
| Director | `director_techvex` | `Director@2024!` |
| Teacher | `profesor_techvex` | `Teacher@2024!` |
| Student | `alumno_techvex` | `Student@2024!` |
| Admin Staff | `admin_techvex` | `Staff@2024!` |

### Instituto de Innovación (`?tenant=innova`)
| Role | Username | Password |
|------|----------|----------|
| Superadmin | `superadmin_innova` | `Admin@2024!` |

---

## 💰 Subscription Plans

| Plan | Price | Students | Teachers |
|------|-------|----------|----------|
| Starter | $299/mo | 100 | 10 |
| Professional | $599/mo | 500 | 50 |
| Enterprise | $1,299/mo | 5,000 | 500 |

---

## 📁 Project Structure

```
univex-saas/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js      PostgreSQL pool + auto-seed
│   │   │   └── schema.sql       Full schema, indexes, triggers
│   │   ├── middleware/
│   │   │   └── auth.js          JWT auth + tenant isolation
│   │   ├── routes/              All API endpoints
│   │   ├── services/
│   │   │   ├── email.js         Nodemailer templates
│   │   │   └── billing.js       Stripe integration
│   │   ├── utils/logger.js      Winston logger
│   │   └── server.js            Express app
│   ├── ecosystem.config.js      PM2 cluster config
│   └── .env.example             Environment template
├── frontend/
│   ├── index.html               Multi-tenant login
│   ├── register.html            Institution self-registration
│   ├── assets/
│   │   ├── css/main.css
│   │   └── js/
│   │       ├── api.js           HTTP client (tenant-scoped)
│   │       ├── login.js         Login + branding isolation
│   │       ├── dashboard-shell.js
│   │       └── ...
│   ├── pages/                   20 tenant app pages
│   └── platform/                God Mode admin panel (8 pages)
└── deploy/
    ├── setup.sh                 One-command Ubuntu setup
    ├── nginx.conf               Nginx + SSL + rate limiting
    └── backup.sh                Daily PostgreSQL backup
```

---

## 🚀 Production Deployment (Ubuntu 22.04)

```bash
# Upload to server
scp -r univex-saas/ user@your-server:/tmp/

# One-command setup (Node 20, PostgreSQL 16, Nginx, PM2, Certbot)
cd /tmp/univex-saas
sudo bash deploy/setup.sh

# Configure your domain
nano /var/www/univex/backend/.env
nano /etc/nginx/sites-available/univex

# Get free SSL
certbot --nginx -d your-domain.com

# Start
pm2 restart univex
```

---

## 🔐 Security

- All DB queries are **parameterized** (`$1, $2...`) — no SQL injection possible
- `password_hash` **never appears** in any API response
- Each tenant's data is **strictly isolated** by `tenant_id` in every query
- **Three separate JWT secrets** — tenant users and platform admins use different tokens
- **Rate limiting** — 300 req/15min API, 15 req/15min auth, 10 req/hr registration
- **Helmet.js** — XSS, HSTS, nosniff, clickjacking protection
- **BCrypt 12 rounds** — password hashing
- **Full audit log** per tenant + separate platform audit log

---

## 📄 License

MIT © 2024 [vxnniDev](https://github.com/vxnnidev)

---

<div align="center">
  <sub>Built by <a href="https://github.com/vxnnidev">vxnniDev</a> · Mexico 🇲🇽</sub>
</div>
