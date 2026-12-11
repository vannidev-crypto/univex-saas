#!/bin/bash
# UniVex — Daily PostgreSQL Backup Script
# Add to cron: 0 2 * * * /var/www/univex/deploy/backup.sh >> /var/log/univex-backup.log 2>&1

set -e
BACKUP_DIR="/var/backups/univex"
DATE=$(date +%Y%m%d_%H%M%S)
KEEP_DAYS=30

mkdir -p "$BACKUP_DIR"

echo "[$DATE] Starting backup..."
PGPASSWORD="$DB_PASSWORD" pg_dump \
  -h "${DB_HOST:-localhost}" \
  -U "${DB_USER:-univex_user}" \
  -d "${DB_NAME:-univex}" \
  --no-password \
  -F c \
  -f "$BACKUP_DIR/univex_$DATE.dump"

# Compress
gzip "$BACKUP_DIR/univex_$DATE.dump"
echo "[$DATE] Backup saved: univex_$DATE.dump.gz"

# Delete old backups
find "$BACKUP_DIR" -name "*.dump.gz" -mtime +$KEEP_DAYS -delete
echo "[$DATE] Cleaned backups older than $KEEP_DAYS days"

# Optional: copy to S3
# aws s3 cp "$BACKUP_DIR/univex_$DATE.dump.gz" "s3://your-bucket/univex-backups/"

echo "[$DATE] Backup complete."
