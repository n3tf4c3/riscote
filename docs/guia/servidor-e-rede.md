# Servidor, rede, salas e recordes

Regra completa da área; o resumo do que vale para qualquer tarefa está no `AGENTS.md` da raiz. Os caminhos seguem o texto original: sem `apps/` ou `packages/`, são relativos ao pacote de que se trata.

- **Fila de comandos no servidor.**
  - Cada comando é simulado uma única vez, na ordem; `seq` repetido ou antigo é descartado.
  - A fila guarda no máximo 8 comandos.
  - Sem comandos por mais de 10 ticks, o jogador segue a simulação com os botões soltos.
  - A física de cada jogador não anda à frente do relógio da sala (auditoria de 2026-11-06, achado 9): `Seat.lag` soma 1 por tick (teto `MAX_LAG`, 10) e cada passo aplicado desconta 1. Mandar acima de 60/s não acelera movimento nem carga; a recuperação de dois por tick só gasta atraso real. Comandos espaçados abaixo de 60/s ainda são aplicados um a um (lado lento do achado 9 em aberto: os testes de rede mandam ~34/s no Windows, e apertar isso pede decidir a tolerância e refazer esses clientes de teste).
  - `ack` informa o último comando aplicado; a reconciliação depende dele.
- **Estado sincronizado.** Os campos de `PlayerSchema` espelham `NetPlayer`, em `float64`, para a reconciliação partir do estado exato do servidor.
- **Previsão só do próprio movimento.** Inimigos, gotas e derrubadas não são previstos. Derrubado, o boneco não obedece aos comandos, mas cai até pousar num chão (`stepDowned`, no servidor e no `Predictor`): derrubado no ar, ficaria fora do alcance do resgate (pedido do usuário em 2026-11-01). Renascimento e derrubada geram correções esperadas.
- **Queda de conexão.** `onDrop` deixa o jogador ausente (`away`: parado, invulnerável e ignorado pelos inimigos) e reserva a vaga por 30 s, que conta na capacidade da sala (local ou da internet, a que ele ocupava). O SDK reconecta sozinho. Recarregar a aba retoma a vaga pelo token guardado em `sessionStorage`. Saída voluntária ou prazo vencido chama `onLeave` e libera a vaga.
  - No cliente, toda entrada que conecta (criar, código, convite, reconexão e o jogador a mais) passa por `adoptRoom` (`protocol.ts`): se o estado inicial não chega ou a sessão falha antes de assumir, a sala provisória sai de vez, e a entrada principal desfaz sessão, vaga guardada e tela (auditoria de 2026-11-06, achado 10). `apps/server/test/cliente-fonte.test.ts` cobra isso na fonte do cliente.
- **Limite de entradas.** 20 tentativas de criar ou entrar em sala por minuto por endereço, com resposta HTTP 429.
  - O endereço vem do socket, gravado em `x-riscote-peer` por `markPeerAddress`, que intercepta o `emit('request')` antes do roteador do Colyseus.
  - Nunca use o IP do Colyseus: ele aceita `X-Forwarded-For` forjado.
  - Atrás de um proxy confiável, configure `RISCOTE_IP_HEADER` (ex.: `cf-connecting-ip`).
- **Limite de salas.** Decisão do usuário em 2026-10-21: no máximo `RISCOTE_MAX_ROOMS` salas abertas (padrão 20, ou seja, 100 jogadores, escolhido pelo usuário com folga sobre a medição no Orange Pi), contadas por `processMetrics.rooms` mais as que estão sendo criadas (`limitRooms` em `joinLimit.ts`).
  - Acima disso, criar sala responde HTTP 503 com `SERVER_FULL`; entrar pelo código numa sala existente continua valendo.
  - Cada endereço mantém no máximo `ROOMS_PER_ADDRESS` (3) salas abertas criadas por ele; a seguinte responde HTTP 429 com `TOO_MANY_ROOMS` (auditoria de 2026-10-23, achado 3: um só endereço lotava as 20). Depende do endereço real: atrás do túnel, `RISCOTE_IP_HEADER=cf-connecting-ip`, senão todos dividem as mesmas 3.
  - O número vem da medição com robôs no próprio Pi (`docs/docker.md`, seção Capacidade). Para subir o padrão, meça de novo lá.
- **Previsão própria.** Previsão e interpolação ficam em `prediction.ts`. O `Predict` do Colyseus 0.18 não é usado por enquanto (decisão para reavaliar).
- **Sala cheia.** A sala só fica trancada ao atingir a capacidade dela (`local + online`, no máximo 5), por isso `describeJoinError` trata "locked" como sala cheia (`ROOM_FULL`). Se algum dia a sala for trancada por outro motivo, mude essa tradução.
- **Placar de recordes.** Decisões do usuário em 2026-10-20: entra no placar o fim da campanha (o último capítulo vencido; desde 2026-11-04 o fim de um capítulo no meio dela não registra, porque a partida continua) e a equipe sem vidas, quando há pontos. A desistência também entra (2026-10-21).
  - `World.endRun` gera um `RunEnd` e a pausa vira `RULES.recordDelay` (40 s); o servidor chama `closeRecords` quando todos escreveram, e a pausa cai para `RULES.recordShow`.
  - A linha é da equipe: pontuação da sala e um nome por jogador, na ordem de chegada; quem não escreve fica como "Jogador N".
  - Um placar por dificuldade, com os 15 melhores (`RECORDS_MAX`) de todas as salas do servidor. Empate não desloca quem chegou antes.
  - O navegador manda só `{ name }` (`MSG_NAME`), validado por `parseRecordName` (até 12 letras ou números, espaço, ponto, hífen e sublinhado); uma vez por jogador e por fim de jogo, com até `RECORD_NAME_TRIES` tentativas. A pontuação vem sempre do `World`.
  - O cliente põe os nomes na tela só com `textContent`.
  - Na capa, "Ver recordes" (pedido do usuário em 2026-10-23) abre o placar das três dificuldades, buscado a cada abertura em `GET /recordes` (`serveJson`, cache de 1 s, CORS aberto) e validado no navegador por `parseRecordsBoard`.
  - Arquivo `recordes.json` em `RISCOTE_DATA_DIR` (no Docker, o volume `riscote_dados` em `/dados`), gravado por troca atômica; linhas inválidas são descartadas ao carregar.
- **Nomes e salas abertas.** Pedido do usuário em 2026-10-21.
  - A capa tem "Seu nome" (lembrado em `localStorage`, `riscote.nome.v1`), mandado como `{ name }` nas opções de criar ou entrar e validado por `parseRecordName`; sem nome ou inválido, o servidor usa "Jogador N". O nome vai em `PlayerSchema.name` e não entra na simulação.
  - Quem entrou com nome já vai com ele para o placar e não fica em `waiting`.
  - Personagem (pedido do usuário em 2026-11-04): a capa tem "Seu personagem", com os cinco riscotes (`CHARACTER_NAMES`, pelo acessório), lembrado em `localStorage` (`riscote.personagem.v1`) e mandado como `{ character }` nas opções de criar ou entrar, validado por `parseCharacter`. O personagem é a vaga (`slot`), que decide o boneco inteiro (cor, rosto, cabelo, acessório, cor das gotas e o surgimento): o `onJoin` dá a vaga pedida se estiver livre, senão a primeira livre, e a capa avisa com qual a pessoa ficou. Dois jogadores nunca têm o mesmo boneco na sala. Os jogadores a mais do mesmo computador ficam com a primeira livre.
  - Criar sala escolhe Aberta (padrão do menu) ou Privada. O servidor só abre com `open: true`: cliente antigo, sem o campo, cria sala privada. A privada chama `setPrivate` no `onCreate` e fica fora do matchmaking por nome (`join`/`joinOrCreate`): só entra quem tem o código (`joinById`; auditoria de 2026-11-06, achado 8).
  - `GET /salas` (`serveRoomList`, cache de 1 s, CORS aberto) lista as salas do processo: a aberta com código e nomes; a privada só com contagem, capítulo, modo e página, nunca código nem nomes. As duas trazem a capacidade e as vagas livres pela internet (`capacity`, `vacant`); sem vaga pela internet, a capa mostra "Cheia". A capa consulta a cada 5 s, só com a aba visível, e entra pelo `joinById` de sempre (o limite de entradas vale igual).
  - Na partida, o cliente compara os jogadores a cada estado e mostra bilhetes "X entrou/saiu da sala", "perdeu a conexão", "voltou", com a cor do boneco; o painel lista quem está na sala. Tudo com `textContent`.
