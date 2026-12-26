# Mapa de arquivos por assunto

Regra completa da área; o resumo do que vale para qualquer tarefa está no `AGENTS.md` da raiz. Os caminhos seguem o texto original: sem `apps/` ou `packages/`, são relativos ao pacote de que se trata.

| Assunto | Caminho |
| --- | --- |
| Parâmetros de movimento e tick | `packages/shared/src/params.ts` |
| Comandos do jogador (máscara de bits) | `packages/shared/src/input.ts` |
| Arenas: formato, layouts ASCII, capítulos e regras de cada fase (`Stage`) | `packages/shared/src/arena.ts`, `packages/shared/src/arenas.ts` |
| Física de plataforma | `packages/shared/src/physics.ts` |
| Protocolo: sala, código, validação de entrada, mensagens de erro | `packages/shared/src/protocol.ts` |
| Previsão, reconciliação e interpolação | `packages/shared/src/prediction.ts` |
| Regras da partida: tinta, inimigos, bola, resgate, vidas, ondas, capítulo, borrão, métricas (`RULES`, `ArenaReport`) | `packages/shared/src/world.ts` |
| Sala autoritativa e estado sincronizado | `apps/server/src/ArenaRoom.ts`, `apps/server/src/state.ts` |
| Limite de tentativas de entrada e endereço real do cliente | `apps/server/src/joinLimit.ts` |
| Placar de recordes: nome, mensagens, arquivo, tela de fim de jogo, `GET /recordes` e botão da capa | `packages/shared/src/records.ts`, `apps/server/src/records.ts`, `apps/client/src/records.ts` |
| Nome do jogador, sala aberta ou privada, lista da capa (`GET /salas`) e avisos de entrada e saída | `packages/shared/src/protocol.ts` (`RoomSummary`), `apps/server/src/roomList.ts`, `ArenaRoom.summary`, `apps/client/src/online.ts`, `net.ts` (`onPresence`) |
| Métricas do processo e teste de carga | `apps/server/src/metrics.ts`, `apps/server/scripts/carga.ts` |
| Cliente online: entrada em sala, sessão, cena | `apps/client/src/online.ts`, `net.ts`, `OnlineScene.ts` |
| Entrada: modos de teclas, gamepad, controles de toque (direcional e botões) e o desenho deles | `apps/client/src/input.ts`, `toque.ts`, `toque.css`, `art/toque.ts` |
| Capa (tela antes de entrar numa sala): logotipo, cena animada, cartão do menu | `apps/client/src/capa.ts`, `capa.css`, `art/capa.ts` |
| Arte, animação e efeitos do cliente | `apps/client/src/art/`, `anim.ts`, `fx.ts` |
| Riscotes articulados: peças, postura de cada instante e desenho no canvas | `apps/client/src/art/riscote.ts`, `movimento.ts`, `art/boneco.ts` |
| Visual de cada capítulo (tema do cenário, pele dos inimigos, chefe) | `apps/client/src/art/capitulos.ts`, `art/pele.ts` (interfaces `Pele` e `PeleChefe`), `art/pele-floresta.ts`, `art/chefe-apontador.ts`, `art/pele-biblioteca.ts`, `art/chefe-calhamaco.ts`, `art/pele-jardim.ts`, `art/chefe-regador.ts`, `art/pele-oficina.ts`, `art/chefe-lapiseira.ts`, `art/pele-castelo.ts`, `art/chefe-dragao.ts` |
| Acabamento de giz de cera nos cenários, no papel da página e no palco da capa | `apps/client/src/art/giz.ts` (`aplicarGiz`, `comTremor`, `gizPapelUrl`, `GIZ_*`); `textures.ts` (`ArtSpec.giz`), `main.ts`, `capa.ts` |
| Cenários em camadas (parallax, recorte da frente, base dos tubos) e o ambiente animado | `apps/client/src/art/arena.ts` (`Cenario`), `art/celulas.ts`, `art/floresta.ts`, `biblioteca.ts`, `jardim.ts`, `oficina.ts`, `castelo.ts`; `apps/client/src/ambiente.ts` |
| Chefes (Mata-Borrão, Apontador, Calhamaço, Regador, Lapiseira, Dragão-Pipa): regras, páginas e capítulo; desenho no cliente | `packages/shared/src/boss.ts`; `apps/client/src/bossView.ts`, `art/boss.ts`, `art/chefe-*.ts` |
| Áudio: direção, inventário, prompts, licenças e pendências | `docs/audio.md` |
| Áudio: síntese dos efeitos e da trilha, masters e codificação | `audio/` (`gerar.ts`, `codificar.sh`) |
| Áudio no cliente: motor, eventos, volumes; catálogo gerado | `apps/client/src/audio/` (`som.ts`, `controles.ts`, `catalogo.ts`), `apps/client/public/audio/` |
| Cliente local (`?local`): ajuste de movimento e medições | `apps/client/src/local.ts`, `ArenaScene.ts`, `tuning.ts`, `metrics.ts` |
| App de Android e iOS: WebView com o jogo embutido, plugins que levam o jogo aos assets do Android e mantêm a tela acesa; no cliente, `IN_APP` | `apps/mobile/` (`App.tsx`, `plugins/jogo.js`, `plugins/tela-acesa.js`, `app.json`), `apps/client/src/app.ts` |
| Testes | `packages/shared/test/`, `apps/server/test/` |
