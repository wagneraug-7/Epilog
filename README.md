# Epilog

Diário pessoal de filmes e séries para Android e iOS, construído com Expo + React Native + TypeScript. Reúne uma tela inicial de descoberta local, avaliações pessoais de `0,1` a `10,0`, anotações, ranking individual e backup versionado. Todos os dados ficam no aparelho, em um banco SQLite local, e podem ser exportados em um backup JSON.

O aplicativo **funciona imediatamente após instalar, sem conta e sem chave do TMDB**: as consultas de metadados passam por um proxy público mantido pelo projeto, que injeta a chave no servidor.

**[Baixar o APK mais recente](https://github.com/wagneraug-7/Epilog/releases)** · **Versão atual: `1.3.0`** · schema SQLite v6 · backup JSON v6.

## Download

O APK Android mais recente está na página de [Releases](https://github.com/wagneraug-7/Epilog/releases). Baixe o arquivo, autorize a instalação de fontes externas no Android e abra o Epilog. Não é necessário criar conta, configurar chave do TMDB ou preencher nenhuma credencial.

## Índice

- [Download](#download)
- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Arquitetura](#arquitetura)
- [Identidade visual](#identidade-visual)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Execução](#execução)
- [Atualizações e versão](#atualizações-e-versão)
- [TMDB e proxy público](#tmdb-e-proxy-público)
- [Scripts](#scripts)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Regras de negócio](#regras-de-negócio)
- [Backup](#backup)
- [Testes](#testes)
- [Limitações conhecidas](#limitações-conhecidas)
- [Privacidade](#privacidade)
- [Atribuição TMDB](#atribuição-tmdb)
- [Licença](#licença)

## Funcionalidades

- **Início (descoberta local)**: hub no estilo Netflix, **100% offline-first**, montado a partir da sua própria biblioteca. No topo, o card **Sugestão para hoje** escolhe um título de forma determinística (reta final → afinidade de gênero → retomada → fila de planejados) e explica o motivo da escolha. Em seguida vêm as prateleiras horizontais dinâmicas **Continuar assistindo** (próximo episódio de cada série em andamento), **Na reta final**, **Porque você curtiu…** (baseada nos gêneros dos seus favoritos), **Quero assistir** (sua fila de planejados), **Para reassistir**, **Adicionados recentemente** e **Assistidos recentemente** (linha do tempo do histórico). Prateleiras sem conteúdo são ocultadas automaticamente.
- **Recomendações externas na Home**: abaixo das prateleiras locais, dois sliders horizontais do TMDB — **séries** e **filmes** — escolhem como título-base um item **concluído com nota ≥ 7,0**, priorizando as melhores notas e alternando entre os favoritos diariamente. Cada slider usa o endpoint de recomendações do TMDB, exclui qualquer título que já esteja na biblioteca (em qualquer status) e mantém cache SQLite de 24h por título-base. Offline, sem conexão ou sem resultados, o slider é ocultado silenciosamente. Tocar em um pôster abre a prévia para importar.
- **Biblioteca**: lista completa com busca local por título/título original, **filtros combinados** de **Tipo** (todos, filmes, séries) e **Status** (todos, assistindo, quero assistir, pausado, concluído, abandonado), contadores, estados de carregamento/erro/vazio e painel de estatísticas colapsável. A ordenação é **persistida** com **9 critérios** — Atividade recente, Por status, A–Z, Z–A, Ano (mais recentes), Ano (mais antigos), Maior progresso, **Maior nota pessoal** e Adicionados recentemente. **Por status** aplica agrupamento visual em seções. Os botões **Ranking** e **Resenhas** abrem, respectivamente, o leaderboard individual e a lista de títulos com avaliação escrita.
- **Histórico cronológico**: cada visualização de filme ou episódio fica registrada em `watch_history`, com data editável, suporte a rewatches e exclusão individual; a exclusão desfaz a marcação do episódio e ressincroniza `last_watched_at`/`completed_at`.
- **Pesquisar**: busca real no TMDB (filmes e séries) **em tempo real conforme você digita** (com debounce), filtro por tipo, resultados locais combinados aos do TMDB, prévia dos detalhes e importação com temporadas e episódios. O termo e os resultados são **preservados** ao abrir um título e voltar; a busca só é limpa quando você troca para outra aba da barra inferior.
- **Preview de séries**: antes de adicionar à biblioteca, a prévia lista as **temporadas** (com os especiais no final) e permite expandir cada uma para consultar **episódios em modo somente leitura** — número, still 16:9, título, data de exibição, duração e sinopse expansível. Temporadas sem episódios e falhas de rede têm estados próprios, sem esconder o botão **Adicionar à biblioteca**.
- **Detalhes e formulários**: telas de detalhe com cabeçalho fixo e enxuto (voltar + ações contextuais) e conteúdo rolável; os modais e sheets de status, nota, temporada e episódio se ajustam automaticamente ao teclado virtual.
- **Configurações**: tema escuro/claro/sistema, configuração avançada opcional de chave própria do TMDB, sincronização das notas do IMDb faltantes, exportação e importação de backup, gestão do cache de imagens (tamanho e limpeza), contadores da biblioteca, informações do app e uma seção **Atualizações** com versão dinâmica, canal OTA, identificador da atualização em execução e verificação manual de OTA/APK.
- **Filmes**: detalhe com capa, sinopse, gêneros, duração, status, nota pessoal (0,1–10,0), anotações gerais, marcação como assistido, histórico de visualizações, atualização de metadados do TMDB (incluindo provedores no Brasil e nota IMDb) e exclusão.
- **Séries**: progresso geral e por temporada, "Em dia", próximo episódio, sugestão de conclusão, nota pessoal (0,1–10,0), anotações gerais, **média automática dos episódios avaliados** exibida ao lado da nota geral, atualização de metadados do TMDB, exclusão e gerenciamento manual de temporadas e episódios.
- **Temporadas**: lista de episódios com still, sinopse, nota pessoal (0,1–10,0), anotações, marcação individual, marcação da temporada inteira, "marcar anteriores", datas de exibição e edição manual.
- **Episódios enriquecidos**: sinopse, imagem (still) com cache offline, nota da comunidade IMDb, campos de nota pessoal e anotações do usuário, tudo editável.
- **Ranking individual**: acessível pelo botão **Ranking** na Biblioteca, com abas **Séries**, **Filmes** e **Episódios** — os formatos nunca são misturados. Exibe o ranking em lista vertical, com os 3 primeiros colocados destacados em violeta. Nos episódios, entram apenas itens com nota e o desempate segue a nota do episódio, a nota da série, a primeira data assistida e, por fim, título/temporada/episódio. Em séries e filmes, o desempate usa nota geral → média dos episódios (séries) → última visualização/atividade.
- **Compartilhamento como imagem**: filmes, séries e episódios avaliados podem gerar cards no padrão Epilog (Obsidiana + Violeta) via `react-native-view-shot`, com pôster, título, código `T05E14`, nota em destaque, resenha opcional e assinatura discreta. O ranking ativo também pode ser exportado como **Meu Top 3–10**, com seletor de posições e espaçamento adaptativo. Tudo é gerado no aparelho e enviado ao menu nativo do sistema por `expo-sharing`.
- **Notas do IMDb**: a nota da comunidade é buscada automaticamente ao abrir um filme ou série sem nota e pode ser sincronizada em lote nas Configurações. A descoberta do identificador usa o TMDB (`external_ids`) e a nota é buscada em cadeia: Cinemeta → JSON-LD da página do IMDb → `api.imdbapi.dev`, sem bloquear a interface quando não há conexão.
- **Atualizações OTA**: `expo-updates` configurado com `runtimeVersion` por `appVersion` e canal `preview`, baixando atualizações em segundo plano na abertura. A tela de Configurações permite checar OTA e um `version.json` remoto opcional para avisar quando há um APK nativo novo. A versão exibida é lida de `Constants.expoConfig.version` e é a mesma de `package.json`/`app.json`.
- **Temporada 0**: os especiais do TMDB são preservados, identificados como "Temporada 0 · Especiais" e exibidos **ao final** da lista de temporadas, depois das temporadas regulares.
- **Cache offline de imagens**: capas e stills são baixadas para o armazenamento do aparelho, com limite e limpeza manual pela tela de Configurações.
- **Cadastro manual**: filmes e séries sem depender da conexão com o TMDB, com validação de título, ano, duração e episódios.
- **Backup**: exportação compartilhável em JSON v6, importação com validação, mesclagem idempotente (incluindo o histórico de visualizações e notas IMDb por episódio) e rollback em caso de falha.
- **Plataformas de streaming**: o TMDB informa onde assistir, alugar ou comprar no **Brasil**, com cache local em SQLite e atualização sob demanda.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Versão | `1.3.0` |
| Runtime | Expo SDK 58, React 19, React Native 0.88 |
| Linguagem | TypeScript (strict) |
| Navegação | Expo Router (rotas em `src/app`) |
| Persistência | `expo-sqlite` com migrações versionadas (schema v6) |
| Metadados | TMDB API v3 via proxy público (padrão) ou chave própria opcional + Cinemeta/IMDb (notas) |
| Arquivos | `expo-file-system`, `expo-document-picker`, `expo-sharing` |
| Imagens | Cache local de capas/stills com `expo-file-system` |
| Compartilhamento | `react-native-view-shot` + `expo-sharing` |
| Atualizações | `expo-updates` (canal `preview`) + `expo-constants` |
| Tema | Tokens próprios com temas claro, escuro e sistema |
| Testes | Jest + `node:sqlite` |

## Arquitetura

O Epilog combina três camadas independentes:

- **Offline-first**: biblioteca, histórico, avaliações, temporadas, episódios e backups vivem apenas no SQLite local (`expo-sqlite`). Home, Biblioteca, detalhes, ranking e resenhas continuam funcionando sem internet.
- **Proxy público do TMDB**: quando há internet, busca, prévias e metadados usam um Cloudflare Worker que guarda a chave do TMDB como segredo no servidor e devolve apenas dados públicos. Nenhuma chave é exigida do usuário final e nenhum dado da biblioteca é enviado. O código e o passo a passo de deploy estão em [`cloudflare-worker/`](cloudflare-worker/README.md).
- **OTA updates**: `expo-updates` entrega correções JavaScript pelos canais `preview` e `production` sem novo APK. O binário nativo só muda quando a versão do app muda.

A chave própria do TMDB continua disponível em **Configurações → Configuração Avançada · Chave própria do TMDB (opcional)**. Quando existe uma chave salva no aparelho, o app usa a API direta do TMDB e ignora o proxy.

## Identidade visual

O Epilog usa um tema escuro obsidiana neutro, com destaque em violeta, e um tema claro equivalente. A paleta prioriza contraste e legibilidade, com cores semânticas próprias para cada status da biblioteca.

| Elemento | Tema escuro | Tema claro |
| --- | --- | --- |
| Fundo | `#0B0D10` | `#F7F8FA` |
| Superfícies / cards | `#14171D` / `#1C2029` | `#FFFFFF` / `#EEF0F4` |
| Bordas | `#232834` | `#E2E5EC` |
| Texto principal | `#F4F6FA` | `#101318` |
| Texto secundário | `#9CA3AF` | `#5B6472` |
| Destaque, links e estrelas | `#8B5CF6` | `#7C3AED` |
| Destaque suave | `rgba(139, 92, 246, 0.16)` | `rgba(124, 58, 237, 0.10)` |
| Assistindo | `#38BDF8` | `#0284C7` |
| Concluído | `#22C55E` | `#15803D` |
| Quero assistir | `#94A3B8` | `#64748B` |
| Pausado | `#F59E0B` | `#B45309` |
| Abandonado | `#EF4444` | `#B91C1C` |

Os tokens ficam em `src/theme/tokens.ts` e o seletor **Claro / Escuro / Sistema** em Configurações. O splash e o ícone adaptativo usam `#0B0D10` como fundo.

## Requisitos

- Node.js 22 ou superior (o projeto foi verificado com Node 26).
- npm 10 ou superior.
- Para testar em aparelho: Expo Go (SDK 58) ou um development build.
- Conexão com a internet para busca, recomendações e metadados do TMDB. Nenhuma chave do TMDB é necessária para o usuário final.

## Instalação

```bash
npm ci
```

`npm ci` instala exatamente as versões de `package-lock.json`. Se você for alterar dependências, use `npm install` (ou, preferencialmente, `npx expo install <pacote>` para manter a compatibilidade com o SDK).

O projeto não versiona `ios/` e `android/`; eles são gerados pela Continuous Native Generation do Expo quando necessário.

## Execução

```bash
npx expo start
```

Depois disso:

- pressione `a` para abrir no Android;
- pressione `i` para abrir no iOS (macOS);
- ou leia o QR code com o Expo Go.

Para gerar um build instalável sem Xcode/Android Studio local:

```bash
# autentique-se uma vez
npx eas-cli@latest login

# build interno (APK) para testar em aparelho
npx eas-cli@latest build --profile preview --platform android

# publicar uma atualização OTA no canal preview (sem novo APK)
npx eas-cli@latest update --channel preview --platform android

# build de produção (AAB para a Play Store / IPA para a App Store)
npx eas-cli@latest build --profile production --platform android
npx eas-cli@latest build --profile production --platform ios

# publicar uma atualização OTA no canal production
npx eas-cli@latest update --channel production --platform android

# enviar para as lojas
npx eas-cli@latest submit --profile production --platform android
npx eas-cli@latest submit --profile production --platform ios
```

Perfis de build disponíveis em `eas.json`:

| Perfil | Uso | Saída | Canal OTA |
| --- | --- | --- | --- |
| `development` | Development client com Metro | APK interno | — |
| `preview` | Teste interno em aparelho | APK interno | `preview` |
| `production` | Lojas | AAB (Android) / IPA (iOS) | `production` |

O `appVersionSource` está em `local`, então `version` em `app.json` é a fonte da versão: a release atual é **`1.3.0`**. Os perfis `preview` e `production` têm `autoIncrement: true` (incrementam `versionCode`/`buildNumber` a cada build) e usam `runtimeVersion` com política `appVersion`: atualizações OTA são compatíveis enquanto a versão nativa não mudar.

## Atualizações e versão

A versão é definida em dois lugares sincronizados: `package.json` (`"version"`) e `app.json` (`"expo.version"`). A tela de Configurações lê a versão em tempo de execução com `Constants.expoConfig?.version`, então não há número fixo no código.

- `runtimeVersion` usa a política **`appVersion`**: atualizações OTA só são entregues a builds com a mesma versão nativa.
- O canal OTA é definido por perfil no `eas.json`: `preview` para testadores e `production` para as lojas.
- `expo-updates` está configurado com `checkAutomatically: "ON_LOAD"` e `fallbackToCacheTimeout: 0`, baixando atualizações em segundo plano sem atrasar a abertura.
- Em **Configurações → Atualizações** é possível ver a versão, o canal, a atualização em execução e verificar manualmente `Updates.checkForUpdateAsync()`.
- Para avisar sobre um APK nativo novo, configure `EXPO_PUBLIC_VERSION_CHECK_URL` (ou `expo.extra.versionCheckUrl` no `app.json`) apontando para um `version.json`:

```json
{
  "version": "1.3.1",
  "apkUrl": "https://exemplo.com/epilog-1.3.1.apk",
  "notes": "Correções desta versão"
}
```

O app só oferece o download quando a versão remota é maior que a instalada. O arquivo é opcional: sem ele, a checagem de APK é ignorada e o OTA continua funcionando.

## TMDB e proxy público

O Epilog **não exige chave do TMDB do usuário final**. No modo padrão, o aplicativo envia as consultas para um Cloudflare Worker (`cloudflare-worker/`) que:

- aceita apenas `GET` nas rotas usadas pelo app (`/3/search/movie`, `/3/search/tv`, `/3/movie/*`, `/3/tv/*`, `/3/trending/*` e `/3/discover/*`);
- injeta a chave v3 guardada no segredo `TMDB_API_KEY`;
- responde com CORS e mantém cache de borda de 12 horas (`Cache-Control: public, max-age=43200`);
- rejeita rotas não permitidas com `403` e métodos diferentes de `GET` com `405`.

Para publicar seu próprio proxy, siga [`cloudflare-worker/README.md`](cloudflare-worker/README.md). O resumo é:

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler secret put TMDB_API_KEY
npx wrangler deploy
```

Depois defina a URL retornada pelo Wrangler no build:

```env
EXPO_PUBLIC_TMDB_PROXY_URL=https://epilog-tmdb-proxy.SEU_SUBDOMINIO.workers.dev
```

No EAS Build, configure a mesma variável no ambiente do projeto (EAS → **Environment variables**) ou no bloco `env` do perfil em `eas.json`. Como o valor é público, ele também pode ficar no `.env` local para testes com `npx expo start --clear`.

### Chave própria (opcional)

Quem preferir usar a própria chave pode abrir **Configurações → Configuração Avançada · Chave própria do TMDB (opcional)**, colar a chave de API v3 e tocar em **Salvar chave**. A chave fica no SQLite do aparelho, nunca é enviada para outro lugar e passa a ter prioridade sobre o proxy. Ao remover a chave, o app volta automaticamente ao proxy público.

Também é possível definir a chave no build:

```env
EXPO_PUBLIC_TMDB_API_KEY=sua_chave_v3_aqui
```

A ordem de prioridade é: **chave salva em Configurações → `EXPO_PUBLIC_TMDB_API_KEY` → proxy público**.

> **Segurança:** variáveis `EXPO_PUBLIC_*` são incorporadas ao bundle JavaScript. Elas **não são segredos** e podem ser extraídas de um APK/IPA. Use apenas a chave pública de API v3, nunca um token privado de leitura v4. A chave usada pelo proxy fica somente como segredo no Cloudflare e não aparece no aplicativo. O arquivo `.env` está no `.gitignore` e não deve ser commitado.

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm start` / `npx expo start` | Inicia o servidor de desenvolvimento |
| `npm run android` | Abre no Android |
| `npm run ios` | Abre no iOS |
| `npm run web` | Abre na web |
| `npm run typecheck` | Verifica tipos com `tsc --noEmit` |
| `npm run lint` | Executa o ESLint (Expo) |
| `npm test` | Executa a suíte Jest |
| `npm run doctor` | Executa `expo-doctor` |
| `npm run verify` | Typecheck + lint + testes |

## Estrutura do projeto

```text
app.json                    # Configuração Expo (versão 1.3.0, splash, ícones, OTA e plugins)
eas.json                    # Perfis de build EAS (canais preview/production)
cloudflare-worker/          # Proxy público do TMDB (Cloudflare Worker)
  src/index.ts              # Rotas permitidas, CORS, cache de borda e segredo da chave
  wrangler.toml             # Configuração pronta para npx wrangler deploy
  README.md                 # Passo a passo de deploy e conexão com o app
docs/BACKUP.md              # Formato e regras do backup JSON v6
assets/images/              # Ícone 1024px, adaptive icon, splash e favicon

src/
  app/                      # Rotas do Expo Router
    (tabs)/                 # Início, Biblioteca, Pesquisar, Configurações
    add.tsx                 # Cadastro manual
    preview.tsx             # Prévia/importação do TMDB
    leaderboard.tsx         # Ranking individual de séries, filmes e episódios
    reviews.tsx             # Resenhas escritas de séries e filmes
    movie/[id].tsx          # Detalhe de filme
    series/[id]/            # Detalhe de série
      index.tsx
      season/[seasonId].tsx # Detalhe de temporada + episódios
  components/
    layout/                 # Screen, DetailScreen, cabeçalhos
    ui/                     # Botões, inputs, chips, skeletons, diálogos…
    share/                  # Cards e sheets de compartilhamento como imagem
      ShareCard.tsx         # Card de avaliação individual
      ShareRankingCard.tsx  # Card de Top 3–10
      ShareReviewSheet.tsx  # Prévia + switch de resenha + captura
      ShareRankingSheet.tsx # Seletor de posições + captura
    media/                  # Cards, prateleiras, listas, histórico, estatísticas e sheets
      MediaRatingSheet.tsx  # Edição de nota 0,1–10,0 e anotações
      MediaReviewCard.tsx   # Resumo da avaliação nas telas de detalhe
      LibrarySortSheet.tsx  # Seletor dos 9 critérios de ordenação
      HeroRecommendationCard.tsx # Card "Sugestão para hoje" da Home
      MediaShelfSection.tsx # Prateleira horizontal reutilizável
      PreviewSeasonSection.tsx # Temporadas expansíveis do preview do TMDB
      PreviewEpisodeCard.tsx   # Episódio somente leitura no preview
      EpisodeDetailSheet.tsx # Edição de episódio, nota e anotações
    forms/                  # Seletor de status
    settings/               # Seções de Configurações (tema, TMDB, atualizações, backup, storage)
  database/
    migrations.ts           # Schema versionado (v6)
    expoDatabase.ts         # Implementação do executor com expo-sqlite
    executor.ts             # Abstração SqlExecutor
    repositories/           # Mídia, séries/episódios, histórico, estatísticas, ranking, resenhas e cache externo
  features/
    home/                   # Recomendações externas do TMDB (seleção, cache e sliders)
    library/domain/
      status.ts             # Status, labels e abas da Biblioteca
      sorting.ts            # 9 critérios de ordenação e agrupamento por status
      leaderboard.ts        # Ranking individual (séries x filmes)
      reviews.ts            # Filtro de títulos com resenha escrita
      recommendations.ts    # Sugestão do dia e prateleiras inteligentes da Home
    media/domain/           # Conversão de dados do TMDB
    series/domain/          # Progresso, "em dia", sugestão de conclusão e rótulos de temporada
    settings/               # Sincronização em lote das notas do IMDb
  hooks/                    # useAsyncData, pull-to-refresh e imagem em cache
  services/
    tmdb/                   # Cliente HTTP e hook do TMDB
    imdb/                   # Notas IMDb: TMDB → Cinemeta → JSON-LD → imdbapi.dev
    backup/                 # Exportação, validação, importação e leitura resiliente no Android
    images/                 # Cache offline de capas/stills
    updates/                # Comparação de versões do version.json
  state/                    # Versão da biblioteca e sessão da busca
  theme/                    # Tokens e ThemeProvider
  types/                    # Modelos de domínio
  utils/                    # Datas, formatação, bytes e concorrência
```

## Regras de negócio

- **Status**: `PLANNED` (planejado), `WATCHING` (assistindo), `COMPLETED` (concluído), `PAUSED` (pausado) e `DROPPED` (abandonado).
- **"Em dia"** é derivado: significa que todos os episódios já exibidos foram assistidos. Não é um status persistido.
- **Conclusão de série** nunca é automática. Quando a produção está encerrada e todos os episódios foram vistos, o app apenas sugere a conclusão.
- **Episódios futuros** continuam contando no progresso total, mas não bloqueiam o "Em dia" nem o próximo episódio.
- **Temporada 0** representa os especiais do TMDB. Ela é preservada, exibida como "Temporada 0 · Especiais" e **não** entra em `totalSeasons` (que conta apenas temporadas regulares).
- **Duplicidade**: títulos do TMDB são únicos por `tmdb_id` + tipo; títulos manuais são únicos por título normalizado + ano + tipo.
- **Atualização de metadados** adiciona temporadas/episódios novos e remove apenas episódios não assistidos que sumiram do TMDB; nunca apaga histórico assistido.
- **Histórico de visualizações**: `watch_history` é a fonte canônica de eventos. Um rewatch cria um novo evento; remover o último evento de um episódio desmarca o episódio e limpa `watched_at`. Para filmes, remover o último evento limpa `last_watched_at`/`completed_at` e reverte `COMPLETED` para `PLANNED`.
- **Estatísticas**: o tempo assistido soma o runtime de **cada evento** do histórico (rewatches contam de novo). Episódios usam o runtime próprio e, quando ausente, o runtime médio da série; durações desconhecidas contam como zero.
- **Avaliações pessoais**: filmes, séries e episódios usam a mesma escala de **0,1 a 10,0**, com uma casa decimal; a nota é arredondada para 1 casa e pode ser removida (`null`). Notas e anotações do título nunca são sobrescritas pela atualização de metadados do TMDB.
- **Média automática dos episódios**: nas séries, a média é calculada em tempo real a partir de `AVG(episodes.user_rating)` e acompanhada da contagem de episódios avaliados. Ela é um dado derivado e não substitui a nota geral da série.
- **Schema SQLite v6**: as migrações v1–v6 continuam preservadas e são aplicadas em ordem. A v4 introduziu `user_rating`/`notes` do título e a conversão de notas antigas de episódios para a escala de 10 pontos; a v5 trouxe IMDb do título e o cache de provedores; a v6 adicionou `imdb_rating` por episódio e o cache de recomendações externas.
- **Sugestão para hoje e prateleiras**: são dados derivados, calculados localmente a cada carregamento da Home, sem chamadas externas. A sugestão segue a prioridade reta final → afinidade de gênero → série em andamento → planejado; prateleiras vazias nunca são exibidas.
- **Recomendações externas**: só entram títulos `COMPLETED` com nota pessoal `>= 7,0` e `tmdb_id`. A escolha do título-base prioriza as maiores notas e rotaciona diariamente entre as 3 melhores. Resultados que já existem na biblioteca (qualquer status) ou duplicados são removidos. O cache por título-base vale 24h e é reutilizado offline; sem conexão, sem cache ou sem resultados, o slider não aparece e nenhum erro é exibido.
- **Compartilhamento**: qualquer filme, série ou episódio com nota ou resenha pode gerar uma imagem PNG. O card usa sempre a paleta Obsidiana + Violeta, independentemente do tema do app. No ranking, são exigidos pelo menos 3 itens avaliados na aba ativa e o usuário escolhe entre 3 e 10 posições. A captura e o compartilhamento acontecem localmente.
- **Versão e OTA**: `package.json` e `app.json` compartilham `1.3.0`; a interface lê `Constants.expoConfig.version`. Com `runtimeVersion` por `appVersion`, atualizações OTA são baixadas em segundo plano no canal `preview` (ou `production`). O `version.json` remoto é opcional e só sugere um APK quando sua versão é maior que a instalada.
- **Backup** mescla dados: títulos existentes mantêm o status atual e têm os episódios assistidos restaurados; filmes já existentes são ignorados e o histórico é mesclado sem duplicar o mesmo `watched_at`.

## Backup

O backup é um arquivo JSON versionado exportado pelo app (Compartilhar) e importado pelo seletor de arquivos do sistema.

- Formato: `epilog-backup`, versão `6` (`BACKUP_VERSION = 6` em `src/services/backup/types.ts`). A importação continua aceitando os formatos `1`, `2`, `3`, `4` e `5`.
- Conteúdo: biblioteca, temporadas, episódios (incluindo sinopse, still, nota de 0,1–10,0, anotações e nota IMDb), avaliação (`userRating`) e anotações gerais do título e histórico de visualizações com rewatches.
- Retrocompatibilidade: campos ausentes em backups antigos são normalizados para `null`. Em backups **anteriores à v4**, notas de episódios `<= 5,0` são convertidas automaticamente para a escala de 10 pontos (`valor × 2`); notas de backups v4, v5 e v6 não são convertidas.
- Migração automática: backups v1/v2 geram o histórico inicial a partir de `watchedAt`/`completedAt`.
- Limites de segurança: 20.000 títulos, 100.000 episódios e 25 MB por arquivo.
- A importação roda em uma única transação: qualquer falha desfaz tudo.
- A mesclagem é idempotente e usa `COALESCE` nos campos de avaliação/anotações/IMDb, sem apagar dados locais já preenchidos; reimportar o mesmo arquivo não duplica títulos nem eventos com o mesmo `watched_at`.

Exemplo mínimo do envelope exportado pela versão `1.3.0`:

```json
{
  "format": "epilog-backup",
  "version": 6,
  "app": "Epilog",
  "appVersion": "1.3.0",
  "exportedAt": "2026-12-09T12:00:00.000Z",
  "items": []
}
```

O formato completo, com exemplo e regras de mesclagem, está em [`docs/BACKUP.md`](docs/BACKUP.md).

## Testes

```bash
npm test
```

Estado atual: **29 suítes e 249 testes aprovados** (`npm test`).

A suíte cobre, com banco SQLite real em arquivo temporário (`node:sqlite`):

- progresso por temporada, progresso geral, próximo episódio, "Em dia" e sugestão de conclusão;
- migração v6 e migração v4 (`user_rating`/`notes`) com conversão de notas antigas de episódios para a escala de 10 pontos;
- marcação/desmarcação de episódios, temporada inteira e episódios anteriores;
- histórico de visualizações: rewatches, edição retroativa, exclusão e ressincronização de datas;
- estatísticas agregadas da biblioteca e do histórico (tempo total, contagens e status);
- atualização de metadados preservando histórico, Temporada 0 e episódios enriquecidos;
- CRUD manual de temporadas/episódios e exclusão em cascata;
- duplicidade de títulos;
- persistência após reabrir o banco;
- exportação, importação, idempotência, validação e rollback do backup v6 (incluindo migração de v1/v2/v3/v4/v5);
- conversão de dados do TMDB (filme, série, temporada 0 e sinopses ausentes);
- rótulos/ordem de status e abas da Biblioteca;
- ordenação da biblioteca com os 9 critérios (incluindo agrupamento por status e maior nota pessoal) e leaderboard separado por tipo, com desempate pela média dos episódios;
- avaliação e anotações de títulos/episódios, incluindo validação de 0,1–10,0, média automática dos episódios e preservação no refresh do TMDB;
- datas em pt-BR: formatação, parsing `DD/MM/AAAA`, datas inválidas, `hoje`, exibição de episódios e tempo relativo;
- formatação de duração assistida (`45 min`, `12h 30min`, `3d 14h`);
- cache de imagens e cliente TMDB com `fetch` simulado (busca, fallback de idioma, erros, modo proxy, prioridade da chave pessoal e recomendações de filmes/séries);
- detalhes de temporada do TMDB (`getTmdbSeasonDetails`): mapeamento de episódios, sinopse no idioma original, cache da sessão e nova tentativa após falha;
- recomendações externas: filtro de concluídos com nota `>= 7,0` e `tmdb_id`, rotação diária, exclusão de títulos da biblioteca, cache de 24h, fallback offline e ocultação silenciosa sem conexão;
- sincronização em lote do IMDb: fila completa com acesso ao TMDB, fallback para títulos com IMDb salvo, contagem de falhas individuais, progresso e ausência de conexão;
- ranking de episódios com ordenação estrita e resenhas (séries/filmes, contadores e episódios comentados);
- migração v6, backup v6 e comparação de versões do `version.json`.

Para rodar tudo de uma vez (tipos + lint + testes):

```bash
npm run verify
```

## Limitações conhecidas

- A interface foi verificada por typecheck, ESLint, testes e bundle Android (`expo export`), mas **não houve validação visual em emulador ou aparelho Android** neste ambiente (sem Android SDK/emulador).
- Os fluxos do TMDB dependem do proxy público (ou de uma chave própria opcional) e de conexão com a internet; sem conexão, o app permanece totalmente funcional com a biblioteca local e o cadastro manual.
- O APK distribuído só usa o proxy se `EXPO_PUBLIC_TMDB_PROXY_URL` tiver sido definida no momento do build. Builds locais sem essa variável e sem chave própria mostram a busca online como indisponível, sem quebrar o restante do app.
- Não há sincronização em nuvem nem multiusuário: o backup JSON é o mecanismo de migração entre aparelhos.
- Atualizações OTA só funcionam em builds **preview** ou **production** instalados no aparelho; no Expo Go e em desenvolvimento o `expo-updates` fica desativado (a seção Atualizações informa isso).
- A comparação de APK com `version.json` depende de uma URL pública configurada; sem ela, apenas o OTA é verificado.

## Privacidade

O Epilog não cria conta, não coleta telemetria e não envia sua biblioteca para servidores. As requisições externas são apenas: o **proxy público do TMDB** (Cloudflare Worker, quando `EXPO_PUBLIC_TMDB_PROXY_URL` está configurada) ou a API direta do TMDB (quando há chave própria), o CDN de imagens do TMDB, notas IMDb via Cinemeta, página pública do IMDb (JSON-LD), `api.imdbapi.dev` e, opcionalmente, o `version.json` configurado para avisar sobre um APK novo. O proxy recebe apenas os parâmetros da consulta (título, idioma, identificador) e devolve dados públicos; ele não recebe a biblioteca nem o histórico do usuário. Os cards compartilhados são gerados e enviados localmente pelo aparelho. Seus dados ficam no SQLite local; exporte backups regularmente antes de trocar de aparelho ou desinstalar o app.

## Atribuição TMDB

O Epilog utiliza a API do TMDB e imagens servidas pelo CDN do TMDB. O projeto não é afiliado, endossado ou certificado pelo TMDB.

Pelos [termos de atribuição do TMDB](https://developer.themoviedb.org/docs/faq), uma aplicação que usa a API deve:

- exibir, em local de destaque e na seção **Sobre** ou **Créditos**, o aviso:
  > This product uses the TMDB API but is not endorsed or certified by TMDB.
  >
  > Este produto utiliza a API do TMDB, mas não é endossado ou certificado pelo TMDB.
- usar um dos [logotipos oficiais aprovados](https://www.themoviedb.org/about/logos-attribution), sem alterar cor, proporção, rotação ou espelhamento;
- manter o logotipo do TMDB menos proeminente que a marca do Epilog, sem sugerir endosso;
- linkar para <https://www.themoviedb.org>.

A tela **Configurações → Sobre o Epilog** já exibe o aviso e o link. O logotipo oficial ainda precisa ser incluído nessa seção antes de uma distribuição pública nas lojas.

O uso da API é gratuito para projetos não comerciais, desde que haja atribuição. Uso comercial exige contato com o TMDB (`sales@themoviedb.org`).

## Licença

Copyright (c) 2026 Wagner Augusto da Silva Júnior. **Todos os direitos reservados.**

O repositório público destina-se exclusivamente à avaliação técnica e portfólio. É proibida a cópia, redistribuição ou publicação de derivados sem autorização expressa. Consulte o arquivo [LICENSE](LICENSE) para os termos completos.

Os dados, imagens, logotipos e marcas do TMDB pertencem ao TMDB e não são cobertos pela licença deste projeto.

