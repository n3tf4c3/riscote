# Regras da partida e das arenas

Regra completa da área; o resumo do que vale para qualquer tarefa está no `AGENTS.md` da raiz. Os caminhos seguem o texto original: sem `apps/` ou `packages/`, são relativos ao pacote de que se trata.

- **Dificuldade.** A sala é criada em `facil`, `medio` (padrão) ou `dificil`, validada por `parseDifficulty`.
  - As diferenças ficam em `DIFFICULTY_RULES` (`protocol.ts`).
  - Fácil: o boneco aguenta 2 toques (o primeiro só tira a proteção, com invulnerabilidade curta) e corre 15% mais rápido.
  - Médio: 1 toque e velocidade normal.
  - Difícil: igual ao médio, mais tinta limitada com recarga nos tubos (`World.limitedInk`).
  - Fora do difícil, a tinta é infinita, e o cliente não desenha tubos nem medidor.
  - O modo desloca a curva das fases sem desfazê-la (2026-10-21): no fácil, avisos 1,42× (`warnTimes`, mínimo 0,85 s), habilidades com intervalo 1,5×, 1 inimigo a menos por fase (nunca abaixo de 3) e borrão aos 90 s; no difícil, intervalo 0,85×.
  - A velocidade entra na previsão: o cliente usa `movementParams(dificuldade)`, igual ao servidor; com parâmetros diferentes, a previsão corrige o tempo todo.
- **Itens.** `World.stepItems` mantém os itens: o primeiro surge aos 10 s da arena e depois um a cada 12 s, até 2 na tela, sobre uma plataforma sorteada pela semente; se ninguém pegar, somem em 10 s.
  - Tipos: força, agilidade, tiro ágil, alcance e invencível (constantes `ITEM_*`).
  - Os quatro primeiros acumulam até `POWER_MAX_LEVEL` (3) e zeram quando o boneco é derrubado. A invencibilidade dura 6 s e renova, sem acumular.
  - Placar no alto da tela (pedido do usuário em 2026-11-01, `OnlineScene.drawHud`): à esquerda, as vidas da equipe em corações (`RULES.teamLives`, cheios os que restam); à direita, os poderes do próprio jogador, com o pote do item e um ponto por nível até `POWER_MAX_LEVEL`, e a invencibilidade com o tempo que falta. O meio fica para a barra do chefe; no aquecimento não aparece. O painel continua com os mesmos números em texto.
  - A agilidade muda a velocidade: servidor e `Predictor` usam `movementParams(dificuldade, nívelDeAgilidade)`. O nível chega em cada estado, e a previsão troca os parâmetros na reconciliação.
- **Tiro carregado.** Pedido do usuário em 2026-11-04. Segurar o ataque por `RULES.chargeTime` (3 s, `CHARGE_TICKS` contados em ticks no `applyInput`, `WorldPlayer.chargeTicks`) e soltar dispara a tinta concentrada (`Drop.big`): grande (`chargeSize`), mais lenta (`chargeSpeed`), vira em bola de uma vez quem toca (`soakToBallBigTeam` + força), mesmo de escudo de frente, atravessa vários (`Drop.hit`, um acerto por inimigo) e desmancha cuspes e brotos no caminho. Desde o mesmo dia (pedido do usuário: segurar não pode gastar uma gota antes), o chute sai no aperto e o tiro, ao soltar: soltar antes da carga cheia dispara a gota normal, com ela cheia só a concentrada, e o aperto que chutou não atira (`WorldPlayer.kicked`); ser derrubado zera a carga; no difícil gasta `chargeInk` (3), e sem ela não sai. A carga vai no estado (`PlayerSchema.charge`, `DropSchema.big`); o cliente conta a do jogador local desde o aperto e desenha o brilho (`drawCharge`: halo na cor clara do jogador, dourado piscando na carga cheia, com um "pronto!") e o disparo (`chargedSplash`), com som próprio: `carga` (sobe enquanto carrega), `carga-cheia` (loop), `carga-pronta` e `tiro-carregado`, tocados por `som.hold` e desligados para quem sai da tela. Testes em `packages/shared/test/carga.test.ts`.
- **Aquecimento e anfitrião.** A sala abre em `PHASE_LOBBY`: todos andam, sem inimigos, sem tempo nem métricas.
  - O anfitrião é o primeiro a chegar; se ele sair, assume o seguinte. Só ele encerra o aquecimento (`MSG_START`, botão ou Enter).
  - `World.start` dimensiona a primeira arena com quem está na sala nesse momento.
  - Sem comando de ninguém por `LOBBY_IDLE_MINUTES` (10) no aquecimento, a sala fecha com `CLOSE_LOBBY_IDLE` e a capa explica o motivo. Uma aba visível manda comando a cada quadro; a escondida não, então quem deixa a aba de lado no aquecimento perde a sala.
- **Capítulo.** Decisões do usuário em 2026-10-21 e 2026-11-01: cada capítulo de `CHAPTERS` tem 4 fases (`ARENAS` é a lista de todas), e o chefe dele (`CHAPTER_BOSSES`) fecha o capítulo na 5ª página. Hoje são o Caderno (Margem, Escadaria, Poço, Andaime; Mata-Borrão), a Floresta Encantada (Clareira, Raízes, Toca, Copas; Apontador) a Biblioteca dos Sonhos (Estantes, Fichário, Atlas, Arquivo; Calhamaço) o Jardim das Lanternas (Canteiros, Lago, Ponte, Pérgola; Regador), a Oficina Mágica (Engrenagens, Polias, Prancheta, Esteira; Lapiseira) e o Castelo das Nuvens (Nuvens, Muralha, Torres, Pináculo; Dragão-Pipa). As fases da Biblioteca são as páginas de Partituras e mapas (guardadas desde que esse capítulo saiu do menu), com ids e nomes novos. O menu escolhe o capítulo; a sala sempre começa pela 1ª fase (`chapterFrom`), e id desconhecido ou antigo cai no capítulo 1. Compacta, Padrão e Ampla ficaram só no `?local` (`GREYBOX`). O fundo de cada tema sai de `TEMAS` em `apps/client/src/art/arena.ts` (sem tema, o caderno).
  - Arena limpa → pausa → virada de página → próxima arena.
  - Campanha (pedido do usuário em 2026-11-04): a sala joga do capítulo escolhido até o último (`campaignFrom` em `arenas.ts`; o `World` recebe `chapterEnds`, as páginas de chefe). Vencido o chefe no meio da campanha: resumo curto (`chapterDelay`, com o próximo capítulo no letreiro), virada de página e o próximo capítulo, com os pontos e as vidas da equipe. O painel e a lista da capa mostram o capítulo e a página dentro dele (`chapterPage`).
  - Depois do último capítulo: resumo com o placar, pontos e vidas zerados, volta à primeira página da campanha.
  - Todos caídos sem vidas → fim de jogo: pontos zerados e a mesma arena recomeça.
  - Desistir (`MSG_GIVE_UP`, só o anfitrião, só em `PHASE_PLAYING`, botão com dois cliques) → `World.giveUp`: a equipe cai, as vidas zeram e é o mesmo fim de jogo, com motivo `desistencia`.
  - Cada arena encerrada gera um `ArenaReport`: uma linha JSON no log do servidor e a mensagem `relatorio` para a sala; o painel tem "Copiar métricas".
- **Encharcado.** Desde 2026-11-03 (o usuário achou que demorava muito para derrubar), o bicho vira bola com 3 gotas (`soakToBall`; 4 com 4 ou 5 jogadores, `soakToBallBigTeam`) e perde um nível a cada 2,2 s (`soakDecay`); antes eram 4, 5 e 1,5 s. Em 2026-11-04 (o usuário achou o jogo rápido), andar, bote e salto de todos os inimigos ficaram 12% mais lentos (`RULES.enemySpeedMult`, 0,88, aplicado em `bySoak`); voos e projéteis não mudaram.
- **Arenas.** Os testes exigem:
  - paredes fechadas;
  - 5 surgimentos de jogador;
  - tubos de tinta nos dois cantos inferiores;
  - andares a menos de `jumpHeight` células;
  - de qualquer plataforma, um tubo em até 3 s;
  - toda célula onde dá para ficar de pé alcançável a partir dos surgimentos (no médio e no fácil), e os inimigos pousando onde os jogadores chegam;
  - pontos de fio (`A`) presos embaixo de uma célula cheia, com chão alcançável a até `threadReach + 1` células;
  - pelo menos 12 células de chão por jogador, e nenhuma fase parecida demais com outra do mesmo tamanho;
  - a curva do capítulo (`arenas.test.ts`, "progressão do capítulo").
