# VPS Deployment — flowos.flamescreative.tech

Single Ubuntu 24.04 host (`5.189.139.121`), Docker Compose production stack (ADR 0042). CI stays green-gated by branch protection; this CD workflow only runs after CI passes on `main`.

## 0. DNS (Vercel, you do this once)

`flamescreative.tech` is Vercel-managed. Add a plain `A` record:

| Type | Name | Value | TTL |
|------|------|-------|-----|
| A | flowos | 5.189.139.121 | 300 |

Verify: `dig +short flowos.flamescreative.tech` returns `5.189.139.121`.

## 1. First-time VPS setup (run once, as root)

```bash
apt-get update && apt-get install -y git ufw certbot
curl -fsSL https://get.docker.com | sh
useradd -m -s /bin/bash flowos-deploy
mkdir -p /opt/flowos /var/backups/flowos /var/www/certbot
chown flowos-deploy:flowos-deploy /opt/flowos /var/backups/flowos
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
```

SSH as `flowos-deploy` from here on:

```bash
ssh flowos-deploy@5.189.139.121
git clone https://github.com/flamescreatioon/Flow-OS.git /opt/flowos
cd /opt/flowos
cp /dev/null .env.prod   # then fill in section 2 below
```

Restricted deploy key (so CD cannot get a shell):

```bash
# On the VPS, as flowos-deploy:
mkdir -p ~/.ssh && ssh-keygen -t ed25519 -f ~/.ssh/id_cd -N '' -C 'flowos-cd'
cat >> ~/.ssh/authorized_keys <<'EOF'
command="cd /opt/flowos && git fetch origin main && git reset --hard origin/main && docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build && docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T api php artisan migrate --force",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty <PASTE ~/.ssh/id_cd.pub CONTENT HERE>
EOF
chmod 600 ~/.ssh/authorized_keys
```

## 2. Production env (`/opt/flowos/.env.prod`, on the VPS only, never committed)

```env
APP_ENV=production
APP_DEBUG=false
APP_URL=https://flowos.flamescreative.tech
FRONTEND_URL=https://flowos.flamescreative.tech
NEXT_PUBLIC_API_URL=https://flowos.flamescreative.tech/api/v1
APP_KEY=<php artisan key:generate --show output>
POSTGRES_DB=flowos
POSTGRES_USER=flowos
POSTGRES_PASSWORD=<long random>
REDIS_PASSWORD=<long random>
DB_CONNECTION=pgsql
DB_HOST=postgres
DB_PORT=5432
DB_DATABASE=flowos
DB_USERNAME=flowos
DB_PASSWORD=<same as POSTGRES_PASSWORD>
REDIS_HOST=redis
REDIS_PORT=6379
CACHE_DRIVER=redis
QUEUE_CONNECTION=redis
SESSION_DRIVER=redis
SESSION_DOMAIN=flowos.flamescreative.tech
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
SANCTUM_STATEFUL_DOMAINS=flowos.flamescreative.tech
CORS_ALLOWED_ORIGINS=https://flowos.flamescreative.tech
MAIL_MAILER=log
LOG_LEVEL=warning
```

## 3. First deploy + TLS

```bash
cd /opt/flowos
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build postgres redis api worker web
docker compose --env-file .env.prod -f docker-compose.prod.yml exec api php artisan migrate --force
docker compose --env-file .env.prod -f docker-compose.prod.yml exec api php artisan key:generate --show  # if APP_KEY unset, copy into .env.prod and re-up
# Issue the cert (nginx serves the ACME challenge over HTTP):
certbot certonly --webroot -w /var/www/certbot -d flowos.flamescreative.tech --email <you>@flamescreative.tech --agree-tos --non-interactive
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d nginx
curl -fsS https://flowos.flamescreative.tech/api/v1/health
```

Renewal (host cron, runs twice daily; nginx reads the live cert path):

```cron
0 3,15 * * * certbot renew --quiet --deploy-hook "cd /opt/flowos && docker compose --env-file .env.prod -f docker-compose.prod.yml restart nginx"
```

## 4. GitHub wiring (you do this once in repo Settings)

1. **Actions secrets** (`Settings → Secrets and variables → Actions`):
   `VPS_HOST=5.189.139.121`, `VPS_USER=flowos-deploy`, `VPS_SSH_KEY=<private key from step 1>`, `VPS_SSH_PORT=22` (optional).
2. **Environment**: create `production`, add yourself as required reviewer if you want an approval gate.
3. **Branch protection** on `main`: require the `CI` workflow green before merge — this is what makes CD safe on push-to-main.
4. **Vercel**: nothing to change; `flamescreative.tech` nameservers stay on Vercel, only the `flowos` A record points at the VPS.

## 5. Day-to-day

- Merge to `main` → CI runs → `Deploy` workflow SSHs in, pulls, rebuilds, migrates, health-checks.
- Manual: Actions → Deploy → Run workflow.
- Rollback: `git reset --hard <sha>` in `/opt/flowos`, then manual workflow run.
- DB backup: `infrastructure/scripts/backup.sh` via host cron to `/var/backups/flowos` (see ADR 0042).

## 6. What is deliberately NOT production-grade yet

- `php artisan serve` is the app server behind nginx. Revisit with FPM/Octane before real load.
- Single host, no replicas. Mail is `log` driver until an SMS/email provider ADR lands.
