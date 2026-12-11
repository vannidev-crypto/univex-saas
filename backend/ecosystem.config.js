/**
 * PM2 Ecosystem Config — UniVex SaaS v2.0
 * Usage: pm2 start ecosystem.config.js
 */
module.exports = {
  apps: [{
    name:         'univex',
    script:       'src/server.js',
    instances:    'max',          // use all CPU cores
    exec_mode:    'cluster',
    watch:        false,
    max_memory_restart: '512M',
    env: {
      NODE_ENV: 'production',
      PORT:     3001,
    },
    error_file:   './logs/pm2-error.log',
    out_file:     './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    restart_delay:   5000,
    max_restarts:    10,
  }],
};
