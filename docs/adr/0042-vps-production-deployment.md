# ADR 0042: VPS Production Deployment

Status: ACCEPTED
Date: 2026-12-04

## Context

flowOS runs locally via native runtimes plus Docker Compose infrastructure (PostgreSQL 16, Redis 7, Mailpit). There is no declared production deployment architecture. The operator has a Ubuntu 24.04 VPS (`5.189.139.121`, root SSH) and a Vercel-managed domain, and wants `flowos.flamescreative.tech` served from the VPS with push-to-main auto-deploy and Let's Encrypt TLS.

## Decision

1. **Single-VPS Docker Compose production** (`docker-compose.prod.yml`, separate from local `docker-compose.yml`): `postgres`, `redis`, `api` (Laravel `artisan serve`), `web` (Next.js `next start`), `worker` (`queue:work`), `nginx` reverse proxy. No Kubernetes, no microservices, no new backing services.
2. **Images built on the VPS** from `apps/api/Dockerfile` (PHP 8.2) and `apps/web/Dockerfile` (Node 20 multi-stage). No registry.
3. **CD via GitHub Actions** (`.github/workflows/deploy.yml`): on push to `main` (CI must be green via branch protection) plus manual dispatch; SSH to VPS, `git pull`, `docker compose -f docker-compose.prod.yml up -d --build`, `migrate --force`.
4. **Domain/TLS**: `flowos` is a plain A record under Vercel DNS pointing at the VPS; TLS is host certbot (Let's Encrypt) mounted into nginx. One hostname serves web and API (`/api/*`, `/sanctum/*` proxied to API).
5. **Prod secrets stay on the VPS** (`/opt/flowos/.env.prod`, GitHub Actions secrets). Never committed.

## Alternatives Considered

- **Vercel for web + VPS for API**: rejected; splits the monolith deploy and complicates Sanctum cookie auth across origins.
- **Registry + watchtower**: rejected; extra moving parts for one host.
- **php-fpm/FastCGI now**: rejected for first cut; `artisan serve` behind nginx matches current runtime and the existing health endpoint. Upgrade path recorded.

## Consequences

### Positive

- One host, one compose file, reproducible deploys.
- Stays a modular monolith; local `docker-compose.yml` untouched and minimal.

### Negative / Trade-offs

- Single host is a single point of failure; no HA.
- `artisan serve` is not a production-grade app server; must be replaced by FPM/Octane before significant load.

## Security / Tenancy Impact

- Postgres/Redis not published to the public interface; nginx is the only 80/443 entrypoint.
- Production env forces `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, explicit `CORS_ALLOWED_ORIGINS`/`SANCTUM_STATEFUL_DOMAINS` for the subdomain only.
- SSH deploy uses a dedicated `flowos-deploy` user with a restricted key, not root.

## Offline / Data Impact

- None: sync protocol unchanged. Postgres volume `postgres_prod_data` is the durable store; nightly `pg_dump` via `infrastructure/scripts/backup.sh` to `/var/backups/flowos`.

## References

- `docker-compose.prod.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`
- `.github/workflows/deploy.yml`, `docs/deployment/vps.md`
- ADR 0017 (Docker dev environment), `docs/architecture/deployment-architecture.md`
- `docs/engineering/ci.md`

## Supersedes / Superseded By

- Extends ADR 0017 into production. Does not supersede it.
