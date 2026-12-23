# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# El contexto de build es la raíz del monorepo: ahí viven el lockfile y los
# workspaces de npm.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS deps

RUN apk add --no-cache openssl libc6-compat

WORKDIR /workspace

COPY package.json package-lock.json ./
COPY services/api/package.json services/api/package.json
COPY services/api/prisma services/api/prisma
COPY apps/app/package.json apps/app/package.json

RUN npm ci --workspace services/api

# ---------------------------------------------------------------------------
# Compilación: TypeScript y cliente de Prisma
# ---------------------------------------------------------------------------
FROM deps AS build

WORKDIR /workspace

COPY services/api services/api

RUN npm run build --workspace services/api

# ---------------------------------------------------------------------------
# Imagen final: solo dependencias de producción
# ---------------------------------------------------------------------------
FROM node:20-alpine AS runtime

RUN apk add --no-cache openssl libc6-compat

WORKDIR /workspace

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY services/api/package.json services/api/package.json
COPY apps/app/package.json apps/app/package.json

# --ignore-scripts evita el postinstall de Prisma (el CLI no está en prod);
# el cliente generado se copia desde la etapa de build.
RUN npm ci --omit=dev --workspace services/api --ignore-scripts

COPY --from=build /workspace/services/api/dist services/api/dist
COPY --from=build /workspace/services/api/nginx/legal services/api/nginx/legal
COPY --from=build /workspace/node_modules/.prisma node_modules/.prisma

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "services/api/dist/main.js"]
