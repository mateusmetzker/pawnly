# API do Pawnly (Fastify). Contexto de build: a raiz do repositório.
# O `npm ci` roda dentro da imagem: argon2 e esbuild têm binário próprio para musl.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Primeiro só os manifestos: a camada do `npm ci` fica em cache enquanto o lock não muda.
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/content/package.json packages/content/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY e2e/package.json e2e/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @pawnly/api --omit=dev --no-audit --no-fund

COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY packages/content packages/content
COPY apps/api apps/api

USER node
ENV PORT=3000
EXPOSE 3000

# O `main.ts` migra o banco no boot e sobe o Fastify. Sem etapa de build: o tsx roda o TypeScript.
CMD ["node_modules/.bin/tsx", "apps/api/src/main.ts"]
