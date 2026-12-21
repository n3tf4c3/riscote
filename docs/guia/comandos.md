# Comandos, parâmetros de URL e medições

Regra completa da área; o resumo do que vale para qualquer tarefa está no `AGENTS.md` da raiz. Os caminhos seguem o texto original: sem `apps/` ou `packages/`, são relativos ao pacote de que se trata.

- `pnpm install`
- `pnpm server`: partidas em ws://localhost:2567. `COLYSEUS_LATENCY=<ms>` simula a latência de ida e volta.
- `pnpm client`: Vite em http://localhost:5173.
  - `?local` abre o modo de ajuste.
  - `?sala=CODIGO` entra direto numa sala.
  - `?servidor=ws://…` troca o servidor.
  - `?tema=floresta` (ou `biblioteca`, `jardim`, `oficina`, `castelo`) veste a arena com outro tema (só o desenho; usado para ver as fases novas em protótipo).
- `pnpm client:build`
- `docker compose up -d --build`: servidor e cliente em containers (cliente em http://localhost:4173); `docker compose down` para. Detalhes em `docs/docker.md`.
- `pnpm --filter ./apps/server carga -- --salas 10 --segundos 30 --servidor ws://localhost:2600`: robôs de carga. Rode antes um servidor separado com `RISCOTE_METRICS=1`, `RISCOTE_JOIN_LIMIT=0`, `RISCOTE_MAX_ROOMS=0` e `PORT=2600`. Medição e limite de salas em `docs/docker.md` (Capacidade).
- `node apps/server/scripts/sonda-rede.ts wss://…`: mede o atraso entre enviar um comando e recebê-lo confirmado. Serve para separar problema de rede/túnel de problema no cliente.
- Variáveis do servidor: ver o comentário no topo de `apps/server/src/index.ts`.
- `?debug` no link expõe `window.riscote` também na versão compilada, para inspeção pelo console.
- `pnpm typecheck`
- `pnpm test`
