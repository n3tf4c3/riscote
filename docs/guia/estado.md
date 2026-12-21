# Estado e etapas

Regra completa da área; o resumo do que vale para qualquer tarefa está no `AGENTS.md` da raiz. Os caminhos seguem o texto original: sem `apps/` ou `packages/`, são relativos ao pacote de que se trata.

Estado atual:
- **Etapa 1** (movimento local em greybox) concluída.
- **Etapa 2** (servidor autoritativo, salas por código, previsão e interpolação) concluída.
- **Etapa 3** (inimigos, mecânica de encharcar e rolar, tinta com recarga nos tubos, derrubada com resgate, vidas da equipe e ondas) implementada.
- **Etapa 4** (capítulo com as arenas e virada de página, borrão de tempo, relatório de métricas por arena) implementada. Em 2026-10-21 os capítulos passaram a ter 4 fases com dificuldade crescente e inimigos novos, mais o chefe.
- **Capítulos novos** (decisões do usuário em 2026-11-01): depois do Caderno vêm cinco capítulos temáticos (Floresta Encantada, Biblioteca dos Sonhos, Jardim das Lanternas, Oficina Mágica, Castelo das Nuvens), cada um com 4 fases, criaturas próprias com poderes próprios e um chefe próprio na 5ª página. Os seis capítulos estão prontos e jogáveis: Caderno (Mata-Borrão), Floresta (Apontador), Biblioteca (Calhamaço), Jardim (Regador), Oficina (Lapiseira) e Castelo (Dragão-Pipa). Partituras e mapas saiu do menu, e as páginas dele viraram as fases da Biblioteca.
- **Playtest remoto** por túnel temporário: `docs/playtest-remoto.md`.
- **Etapa 5** (reconexão com vaga reservada, limite de tentativas de entrada, rede instável e carga medida) implementada. Falta o teste com jogadores em redes reais.
- **No ar** desde 2026-10-20: `https://riscote.win` (servidor em `play.riscote.win`), pelo túnel `riscote` da Cloudflare, rodando no Orange Pi.

- **Apps de Android e iOS** (`PLANEJAMENTO.md`, seção 9). Decisões do usuário em 2026-10-22: Expo com WebView, com o cliente web embutido, e Android primeiro, numa prova de conceito sem loja. A prova de conceito do Android (`apps/mobile`) roda no emulador; falta o teste no aparelho do usuário.
