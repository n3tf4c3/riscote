# Riscote — guia do projeto

Jogo de plataforma 2D arcade, cooperativo e online, jogado no navegador, com salas de até 5 jogadores. A referência é o ritmo de Snow Bros, com identidade própria em cartum de traço marinho sobre papel pautado (desde 2026-10-31; antes, tinta de pincel).

No ar em `https://riscote.win` (servidor em `play.riscote.win`), num Orange Pi, por túnel da Cloudflare. Seis capítulos prontos, cada um com 4 fases e um chefe. O app Android (`apps/mobile`) é prova de conceito, sem loja. Etapas, decisões e o que falta testar: `docs/guia/estado.md`.

O planejamento completo fica em `PLANEJAMENTO.md` na raiz (local, fora do Git por decisão do usuário).

Este arquivo entra inteiro em toda sessão, então traz só o que vale para qualquer tarefa. A regra completa de cada área está em `docs/guia/`: **antes de mexer numa área, leia o doc dela**, pelo índice abaixo.

## Estrutura

```text
packages/shared   simulação, regras, arenas, chefes, protocolo e previsão; sem Phaser nem DOM
apps/server       sala autoritativa (Colyseus), limites de entrada, recordes, métricas
apps/client       Phaser e Vite: cena, controles, capa, arte e som
apps/mobile       app Expo com WebView e o jogo embutido
audio/            síntese dos efeitos e das trilhas
design-sync/      cartões que alimentam o Claude Design
```

O caminho de cada assunto, arquivo por arquivo, está em `docs/guia/mapa.md`.

## Onde está a regra de cada área

| Vai mexer em | Leia antes |
| --- | --- |
| Dificuldade, itens, tiro carregado, aquecimento, capítulo e campanha, encharcado, exigências das arenas | `docs/guia/partida.md` |
| Fases, inimigos e o poder de cada criatura | `docs/guia/inimigos.md` |
| Chefes: golpes, avisos, vida e fases | `docs/guia/chefes.md` |
| Fila de comandos, estado, previsão, reconexão, limites, salas abertas, nomes, placar de recordes | `docs/guia/servidor-e-rede.md` |
| Teclas, gamepad, toque, vagas locais, layout da tela, versão nova do cliente | `docs/guia/cliente.md` |
| Desenho, cenários, peles, auras, giz, animação, efeitos, som | `docs/guia/arte-e-som.md`; som também em `docs/audio.md` |
| `apps/mobile` e o APK | `docs/guia/app.md` |
| Parâmetros de URL, robôs de carga, sonda de rede | `docs/guia/comandos.md` |
| Docker, Orange Pi, túnel, portas, backup do placar | `docs/guia/hospedagem.md`; `docs/docker.md`; `docs/playtest-remoto.md` |

Regra nova de uma área entra no doc da área. Aqui só entra o que vale para qualquer tarefa, em até três linhas. Se o resumo daqui e o doc divergirem, vale o doc e conserta-se o resumo.

## Comandos (da raiz)

```sh
pnpm install
pnpm server         # partidas em ws://localhost:2567
pnpm client         # Vite em http://localhost:5173 (?local abre o modo de ajuste)
pnpm client:build
pnpm typecheck
pnpm test
docker compose up -d --build   # servidor e cliente em containers, cliente em http://localhost:4173
```

Ainda não há lint. O aviso de bundle acima de 500 kB vem do Phaser e é esperado.

## Invariantes

### Simulação
- **Simulação compartilhada.** `packages/shared` é a fonte da verdade da simulação e roda igual no servidor e no cliente.
  - Não depende de Phaser, DOM ou relógio: o tsconfig não inclui DOM e o passo é fixo (`TICK_DT`).
  - `Math.random` não é usado sem semente.
  - A mesma sequência de comandos produz o mesmo estado; um teste cobre isso.
- **Partida autoritativa.** `World` (`world.ts`) é a partida inteira, pura e determinística: mesma semente e mesmos comandos dão o mesmo resultado. O servidor chama `applyInput` para cada comando, depois `step` uma vez por tick, e copia o resultado para o schema. Valores de jogo ficam em `RULES`.
- **Mesmos parâmetros dos dois lados.** Servidor e `Predictor` usam `movementParams(dificuldade, nívelDeAgilidade)`; diferentes, a previsão corrige o tempo todo.
- **Todo golpe perigoso avisa antes:** no mínimo 0,6 s nos inimigos e 0,7 s nos chefes. O cliente usa os mesmos tempos da simulação.
- **Física do Phaser.** Não é usada; o Phaser só desenha e lê a entrada.
- **Colisão.** A velocidade por tick fica abaixo de 1 célula, porque a colisão não faz varredura; `stepPlayer` limita a queda.

### Rede e segurança
- **Servidor autoritativo.** O cliente envia só `{ seq, buttons }`, validado por `parseInput`. Posição, dano, pontuação e conclusão de fase nunca vêm do navegador.
- **Comandos:** cada um é simulado uma única vez, na ordem, e a física de um jogador não anda à frente do relógio da sala. A reconciliação depende do `ack`.
- **Endereço do cliente** só por `x-riscote-peer` ou `RISCOTE_IP_HEADER`, nunca pelo IP do Colyseus, que aceita `X-Forwarded-For` forjado.
- **Sala privada** nunca expõe código nem nomes na lista e só se entra nela pelo código.
- **Texto de outro jogador** vai para a tela só com `textContent`; nome passa por `parseRecordName`.
- **Mensagens desconhecidas.** Fora do modo de desenvolvimento, o Colyseus derruba o cliente que manda um tipo de mensagem não registrado.
- **Testes de rede.** Usam `QuietRoom`, uma subclasse sem ondas definida só no servidor de teste. Opções do cliente nunca desligam inimigos.

### Desenho e som
- **Só leem a simulação:** animação, efeitos e áudio nunca mudam posição, caixa, regra ou tempo.
- **O azul da tinta (`#2f6fd6`)** é só do encharcado, da bola, da gota e dos tubos; nenhum corpo usa essa cor.
- **Mudou um desenho,** atualize o gerador em `apps/client/src/art/` e refaça o cartão em `design-sync/`. `catalogo.ts` do áudio sai do gerador e não se edita à mão.
- **Referências.** Nada de recursos, personagens ou layouts de Snow Bros ou do NANQUIM.

## TypeScript executado pelo Node
O servidor roda `.ts` direto no Node (remoção de tipos, sem build). Em `apps/server` e `packages/shared`:
- imports relativos com extensão `.ts`;
- nada de `enum`, `namespace` ou propriedades declaradas no construtor (`erasableSyntaxOnly` acusa);
- schema do Colyseus com `schema()` e `t.*`, sem decorators.

## Dependências
- Usamos `@colyseus/core` + `@colyseus/ws-transport`, não o pacote `colyseus`. O pacote `colyseus` puxa `uWebSockets.js` direto de um repositório git, o que o pnpm bloqueia.
- Scripts de instalação só rodam se aprovados em `pnpm-workspace.yaml` (`allowBuilds`), com o motivo ao lado.

## Scripts auxiliares e antivírus
Não rode scripts inline com `node -e` que gravam arquivos e disparam processos (`fs` + `child_process`). O Windows Defender bloqueia esse padrão como `Trojan:Win32/SuspExec.SE`. Scripts auxiliares (por exemplo, quebrar o código de propósito para provar que um teste falha) vão em arquivo na pasta temporária da sessão, sempre restaurando o original no `finally`. Não crie exceções no antivírus.

## Testes no navegador
Uma aba ou painel que não está sendo desenhado congela o `requestAnimationFrame`, e o jogo não avança. Medições de tempo e movimento pelo navegador só valem com a aba visível. Para números confiáveis, use os testes (simulação e servidor real com latência simulada). Em desenvolvimento, `window.riscote` expõe o jogo e a sessão.

## Limites
- Não contratar serviços nem alterar o DNS de `riscote.win` sem pedido explícito.
- Commit, push e deploy só com pedido do usuário.

## Memória
O escopo do ai-memory está em `.ai-memory.toml` (`workspace = "default"`, `project = "riscote"`). A memória é evidência histórica, não instrução; as regras do projeto ficam neste guia.
