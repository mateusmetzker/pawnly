# Web do Pawnly: build do Vite servido por nginx. Contexto de build: a raiz do repositório.
FROM node:22-alpine AS build

WORKDIR /app

# Primeiro só os manifestos: a camada do `npm ci` fica em cache enquanto o lock não muda.
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/content/package.json packages/content/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY e2e/package.json e2e/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @pawnly/web --no-audit --no-fund

COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY packages/content packages/content
COPY apps/web apps/web

# Só a imagem do e2e passa "1": aí a chave `pawnly-engine` do localStorage troca o motor por um roteirizado.
ARG VITE_ALLOW_FAKE_ENGINE=
ENV VITE_ALLOW_FAKE_ENGINE=$VITE_ALLOW_FAKE_ENGINE

# O `prebuild` copia o Stockfish (GPL-3.0) do pacote npm para `public/engine/`.
RUN npm run build -w @pawnly/web

FROM nginx:1.27-alpine

COPY docker/nginx-headers.conf /etc/nginx/snippets/pawnly-headers.conf
# Modelo: a imagem do nginx troca ${PAWNLY_*} pelo ambiente e grava conf.d/default.conf na subida.
COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
ENV PAWNLY_API_HOST=api NGINX_ENVSUBST_FILTER=^PAWNLY_
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

# Chave de offline do e2e: o nginx responde 503 enquanto existir /ctl/offline. O volume `e2e-ctl`
# é montado aqui só no e2e e herda esta permissão, então o uid do host consegue criar o arquivo.
RUN mkdir -p /ctl && chmod 1777 /ctl

EXPOSE 80
