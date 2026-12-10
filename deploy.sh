#!/bin/bash

# Deployment script for Isha Systems
# Run this on your production server

set -e

echo "🚀 Deploying Isha Systems..."

# Pull latest code
echo "📥 Pulling latest code from GitHub..."
git pull origin master

# Build first, then recreate. Images are built while the current containers keep
# serving, so a slow build no longer takes the site down and a failed build
# leaves the running stack untouched.
echo "🐳 Building and starting Docker containers..."
docker-compose -f docker-compose.prod.yml up -d --build --remove-orphans

# Check if containers are running
echo "✅ Checking container status..."
docker ps | grep ishasystems-web
docker ps | grep ishasystems-backend
docker ps | grep ishasystems-espocrm

echo "🎉 Deployment complete!"
echo "Website should be accessible at http://localhost:8085"
echo "CRM should be accessible at http://localhost:8085/crm/"
echo ""
echo "Next steps:"
echo "1. Test locally: curl http://localhost:8085"
echo "2. Test backend health (via web proxy): curl http://localhost:8085/api/health"
echo "3. Test CRM (via web proxy): curl -I http://localhost:8085/crm"
echo "4. Setup SSL: sudo certbot --nginx -d ishasystems.com -d www.ishasystems.com"
echo "5. Reload Nginx: sudo nginx -t && sudo systemctl reload nginx"
echo ""
echo "Note: the CRM uses the Postgres instance installed on this server"
echo "(ESPOCRM_DATABASE_HOST in .env). The containerized DB is local-only:"
echo "docker-compose.crm-local.yml."
