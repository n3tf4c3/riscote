# App de Android e iOS

Regra completa da área; o resumo do que vale para qualquer tarefa está no `AGENTS.md` da raiz. Os caminhos seguem o texto original: sem `apps/` ou `packages/`, são relativos ao pacote de que se trata.

- App Android (prova de conceito, APK local sem EAS):
  - `pnpm --filter @riscote/mobile jogo`: compila o cliente com `--mode app` em `apps/mobile/web/jogo`;
  - em `apps/mobile`, `pnpm expo prebuild --platform android` (só na primeira vez ou ao mudar `app.json`, plugins ou dependências nativas) e depois `cd android && ./gradlew assembleRelease`;
  - o APK sai em `android/app/build/outputs/apk/release/app-release.apk`, assinado com a chave de depuração (só para instalar à mão).
- **App (`apps/mobile`).** Prova de conceito de 2026-10-22, só Android por enquanto.
  - A WebView abre `file:///android_asset/jogo/index.html`. O Chromium não faz `fetch` de `file://`, e o som é carregado assim; um adaptador injetado em `App.tsx` lê esses arquivos por `XMLHttpRequest`. O jogo em si não sabe disso.
  - Com `IN_APP` (build `--mode app`), o cliente pula o aviso de só computador e a checagem de versão nova, usa `wss://play.riscote.win`, esconde o link do modo local e faz o convite apontar para `https://riscote.win/`.
  - Tela deitada e barras do sistema escondidas vêm do `app.json` e do `App.tsx`; `android/`, `web/` e `dist/` são gerados e ficam fora do Git.
  - Tela acesa: `plugins/tela-acesa.js` liga `FLAG_KEEP_SCREEN_ON` no `onCreate` da `MainActivity`, sem depender do JS. O `useKeepAwake` ligava pelo JS uma vez só, e a falha era engolida (no aparelho do usuário a tela desligava no meio da partida, 2026-10-23).
  - WebView endurecida (auditoria de 2026-10-23, achado 4): só `file://*` navega dentro do app (o resto abre no navegador do sistema), sem acesso universal a `file://`, depuração só em `__DEV__` e `allowBackup: false`.
  - O workspace usa `nodeLinker: hoisted` (convenção da casa para Expo): com a estrutura isolada do pnpm, o build C++ do React Native no Windows trava. O `Dockerfile` copia também `apps/mobile/package.json`, porque o lockfile só confere com todos os pacotes.
