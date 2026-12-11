#!/bin/bash
# ═══════════════════════════════════════════════════════════════════
# UniVex SaaS v2.0 — Setup Script
# Run as: sudo bash setup.sh
# Tested on: Ubuntu 22.04 LTS
# ═══════════════════════════════════════════════════════════════════
set -e

echo "🚀 UniVex SaaS — Setup Script"
echo "================================"

# 1. System update
echo "📦 Updating system packages..."
apt-get update -qq && apt-get upgrade -y -qq

# 2. Node.js 20 LTS
echo "📦 Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs -qq

# 3. PostgreSQL 16
echo "📦 Installing PostgreSQL 16..."
apt-get install -y postgresql postgresql-contrib -qq
systemctl enable postgresql
systemctl start postgresql

# 4. Nginx
echo "📦 Installing Nginx..."
apt-get install -y nginx -qq
systemctl enable nginx

# 5. Certbot (Let's Encrypt)
echo "📦 Installing Certbot..."
apt-get install -y certbot python3-certbot-nginx -qq

# 6. PM2
echo "📦 Installing PM2..."
npm install -g pm2

# 7. Create PostgreSQL database and user
echo "🗄️  Setting up PostgreSQL..."
DB_PASS=$(openssl rand -hex 32)
sudo -u postgres psql << SQLEOF
CREATE USER univex_user WITH ENCRYPTED PASSWORD '$DB_PASS';
CREATE DATABASE univex OWNER univex_user;
GRANT ALL PRIVILEGES ON DATABASE univex TO univex_user;
\c univex
GRANT ALL ON SCHEMA public TO univex_user;
SQLEOF
echo "✅ PostgreSQL: user=univex_user password=$DB_PASS database=univex"

# 8. Generate JWT secrets
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")
JWT_REFRESH=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")
JWT_PLATFORM=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")

# 9. App directory
echo "📁 Setting up app directory..."
mkdir -p /var/www/univex
APP_DIR=/var/www/univex

# Copy app if in current directory
if [ -d "./univex-saas" ]; then
  cp -r ./univex-saas/* $APP_DIR/
fi

# 10. Install npm packages
cd $APP_DIR/backend
npm install --production

# 11. Write .env
cat > $APP_DIR/backend/.env << ENV
NODE_ENV=production
PORT=3001
APP_URL=https://CHANGE_YOUR_DOMAIN.com

DB_HOST=localhost
DB_PORT=5432
DB_NAME=univex
DB_USER=univex_user
DB_PASSWORD=$DB_PASS
DB_POOL_MAX=20
DB_SSL=false

JWT_SECRET=$JWT_SECRET
JWT_REFRESH_SECRET=$JWT_REFRESH
JWT_PLATFORM_SECRET=$JWT_PLATFORM
JWT_EXPIRES_IN=8h

BCRYPT_ROUNDS=12
ALLOWED_ORIGINS=https://CHANGE_YOUR_DOMAIN.com

EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=CHANGE_ME
EMAIL_PASS=CHANGE_ME
EMAIL_FROM="UniVex" <noreply@CHANGE_YOUR_DOMAIN.com>

LOG_LEVEL=info
ENV
echo "✅ .env created at $APP_DIR/backend/.env"

# 12. Nginx config
cp $APP_DIR/deploy/nginx.conf /etc/nginx/sites-available/univex
ln -sf /etc/nginx/sites-available/univex /etc/nginx/sites-enabled/univex
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# 13. PM2 setup
cd $APP_DIR/backend
pm2 start ecosystem.config.js
pm2 save
pm2 startup

echo ""
echo "════════════════════════════════════════"
echo "  ✅ UniVex SaaS instalado correctamente"
echo "════════════════════════════════════════"
echo ""
echo "  PRÓXIMOS PASOS:"
echo "  1. Edita: $APP_DIR/backend/.env"
echo "     → Cambia APP_URL a tu dominio real"
echo "     → Configura EMAIL_USER y EMAIL_PASS"
echo "     → Agrega STRIPE_SECRET_KEY si usas pagos"
echo ""
echo "  2. Configura SSL con Let's Encrypt:"
echo "     certbot --nginx -d tu-dominio.com -d www.tu-dominio.com"
echo ""
echo "  3. Edita el Nginx config:"
echo "     nano /etc/nginx/sites-available/univex"
echo "     (cambia tu-dominio.com por tu dominio real)"
echo ""
echo "  4. Reinicia el servidor:"
echo "     pm2 restart univex"
echo ""
echo "  5. Credenciales demo:"
echo "     Platform:  platform / SuperAdmin@2024!"
echo "     TechVex:   superadmin_techvex / Admin@2024!"
echo "     Alumno:    alumno_techvex / Student@2024!"
echo ""
