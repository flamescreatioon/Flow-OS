# flowOS Web — production image (ADR 0042).
# Node 20 matches CI. Multi-stage: deps -> build -> standalone runtime.
# NEXT_PUBLIC_API_URL is baked at build time from the build arg.
FROM node:20-bookworm-slim AS deps

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-bookworm-slim AS build

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . ./

ARG NEXT_PUBLIC_API_URL=https://flowos.flamescreative.tech/api/v1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

RUN npm run build

FROM node:20-bookworm-slim AS runtime

ENV NODE_ENV=production

RUN useradd --create-home --uid 1001 nextjs
WORKDIR /app

COPY --from=build --chown=nextjs:nextjs /app/package.json ./package.json
COPY --from=build --chown=nextjs:nextjs /app/node_modules ./node_modules
COPY --from=build --chown=nextjs:nextjs /app/.next ./.next
COPY --from=build --chown=nextjs:nextjs /app/next.config.js ./next.config.js
# No /public dir in apps/web yet; add the COPY back when one exists.

USER nextjs

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

EXPOSE 3000

CMD ["npm", "run", "start", "--", "-p", "3000"]
