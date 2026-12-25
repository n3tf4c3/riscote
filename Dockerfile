# Imagens do Riscote: `server` (partidas) e `client` (página estática).
# Multi-arquitetura (linux/amd64 e linux/arm64, para o Orange Pi); ver docs/docker.md.

# Patch exato, não descer abaixo dele: 24.22.3 traz as correções de segurança de novembro de 2026
# (https://nodejs.org/en/blog/vulnerability/november-2026-security-releases); a 24.22.1 já corrigia
# a CVE-2026-111497 (Brotli do node:zlib). Tag com digest (índice multiarquitetura, amd64 e arm64):
# a imagem não muda se a tag for republicada. Ao trocar a versão, troque os dois.
ARG NODE_IMAGE=node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5
ARG PNPM_VERSION=12.10.0

# Manifestos do workspace: o lockfile só confere com todos os pacotes presentes.
FROM ${NODE_IMAGE} AS workspace
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/client/package.json apps/client/
COPY apps/mobile/package.json apps/mobile/
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/

# Servidor: o Node roda o TypeScript direto (remoção de tipos), sem build.
# As dependências de workspace ficam como links do pnpm: o Node não remove tipos
# de arquivos dentro de node_modules, então `pnpm deploy` (que copia) não serve.
FROM workspace AS server-deps
RUN pnpm install --frozen-lockfile --prod --filter @riscote/server...

FROM ${NODE_IMAGE} AS server
ENV NODE_ENV=production
WORKDIR /app
COPY --from=server-deps /app ./
COPY packages/shared/src packages/shared/src
COPY apps/server/src apps/server/src
# Ponto de montagem do placar: um volume novo herda o dono desta pasta e o usuário node pode gravar.
RUN mkdir /dados && chown node:node /dados
USER node
EXPOSE 2567
CMD ["node", "apps/server/src/index.ts"]

# Cliente: compilado na arquitetura de quem constrói (o resultado é só HTML e JS).
FROM --platform=$BUILDPLATFORM workspace AS client-build
RUN pnpm install --frozen-lockfile --filter @riscote/client...
COPY packages/shared packages/shared
COPY apps/client apps/client
RUN pnpm --filter @riscote/client build

# nginx sem root (usuário 101, porta 8080), para rodar sem capabilities e só leitura.
FROM nginxinc/nginx-unprivileged:1.29-alpine AS client
COPY --from=client-build /app/apps/client/dist /usr/share/nginx/html
EXPOSE 8080
