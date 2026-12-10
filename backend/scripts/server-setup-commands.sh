#!/usr/bin/env bash
# Run these commands on the VPS (Ubuntu/Debian). Run as a user with sudo privileges.
set -e

# 1) Install Node 18, Git, Nginx
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get update
sudo apt-get install -y nodejs nginx git

# 2) Install PM2 globally
sudo npm i -g pm2

# 3) Create deploy directory (customize path if you prefer)
sudo mkdir -p /var/www/mrp
sudo chown $USER:$USER /var/www/mrp

# 4) Allow firewall rules (optional)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'

# 5) (Optional) Clone repo (if you want to test manually)
# git clone https://github.com/hamza566-cyber/mrpsystem.git /var/www/mrp
# cd /var/www/mrp && git checkout release/hostinger
# npm ci && npm run build

# 6) Start with PM2 (example)
# pm2 start ecosystem.config.js --env production
# pm2 save
# pm2 startup  # follow the printed instructions to enable on boot

# 7) Nginx config: copy deploy/nginx/ampracore.conf to /etc/nginx/sites-available/ampracore
# sudo cp deploy/nginx/ampracore.conf /etc/nginx/sites-available/ampracore
# sudo ln -s /etc/nginx/sites-available/ampracore /etc/nginx/sites-enabled/
# sudo nginx -t && sudo systemctl reload nginx

# 8) Obtain SSL with certbot
# sudo apt-get install -y certbot python3-certbot-nginx
# sudo certbot --nginx -d ampracore.com -d www.ampracore.com

echo "Server setup commands finished. Follow commented steps to deploy the application."