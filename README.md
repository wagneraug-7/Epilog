# Epilog

Diário pessoal de filmes e séries para Android e iOS, construído com Expo + React Native + TypeScript. Reúne uma tela inicial de descoberta local, avaliações pessoais de `0,1` a `10,0`, anotações, ranking individual e backup versionado. Todos os dados ficam no aparelho, em um banco SQLite local, e podem ser exportados em um backup JSON.

**Versão atual: `1.2.0`** · schema SQLite v5 · backup JSON v5.

## Índice

- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Identidade visual](#identidade-visual)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Execução](#execução)
- [Chave do TMDB](#chave-do-tmdb)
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
- **Biblioteca**: lista completa com busca local por título/título original, **filtros combinados** de **Tipo** (todos, filmes, séries) e **Status** (todos, assistindo, quero assistir, pausado, concluído, abandonado), contadores, estados de carregamento/erro/vazio e painel de estatísticas colapsável. A ordenação é **persistida** com **9 critérios** — Atividade recente, Por status, A–Z, Z–A, Ano (mais recentes), Ano (mais antigos), Maior progresso, **Maior nota pessoal** e Adicionados recentemente. **Por status** aplica agrupamento visual em seções. O botão **Ranking** abre o leaderboard individual de séries e filmes.
- **Histórico cronológico**: cada visualização de filme ou episódio fica registrada em `watch_history`, com data editável, suporte a rewatches e exclusão individual; a exclusão desfaz a marcação do episódio e ressincroniza `last_watched_at`/`completed_at`.
- **Pesquisar**: busca real no TMDB (filmes e séries) **em tempo real conforme você digita** (com debounce), filtro por tipo, resultados locais combinados aos do TMDB, prévia dos detalhes e importação com temporadas e episódios. O termo e os resultados são **preservados** ao abrir um título e voltar; a busca só é limpa quando você troca para outra aba da barra inferior.
- **Preview de séries**: antes de adicionar à biblioteca, a prévia lista as **temporadas** (com os especiais no final) e permite expandir cada uma para consultar **episódios em modo somente leitura** — número, still 16:9, título, data de exibição, duração e sinopse expansível. Temporadas sem episódios e falhas de rede têm estados próprios, sem esconder o botão **Adicionar à biblioteca**.
- **Detalhes e formulários**: telas de detalhe com cabeçalho fixo e enxuto (voltar + ações contextuais) e conteúdo rolável; os modais e sheets de status, nota, temporada e episódio se ajustam automaticamente ao teclado virtual.
- **Configurações**: tema escuro/claro/sistema, chave do TMDB (salvar, testar e remover), exportação e importação de backup, gestão do cache de imagens (tamanho e limpeza), contadores da biblioteca e informações do app.
- **Filmes**: detalhe com capa, sinopse, gêneros, duração, status, nota pessoal (0,1–10,0), anotações gerais, marcação como assistido, histórico de visualizações e exclusão.
- **Séries**: progresso geral e por temporada, "Em dia", próximo episódio, sugestão de conclusão, nota pessoal (0,1–10,0), anotações gerais, **média automática dos episódios avaliados** exibida ao lado da nota geral, atualização de metadados do TMDB, exclusão e gerenciamento manual de temporadas e episódios.
- **Temporadas**: lista de episódios com still, sinopse, nota pessoal (0,1–10,0), anotações, marcação individual, marcação da temporada inteira, "marcar anteriores", datas de exibição e edição manual.
- **Episódios enriquecidos**: sinopse, imagem (still) com cache offline, nota da comunidade e campos de nota pessoal e anotações do usuário, tudo editável.
- **Ranking individual**: acessível pelo botão **Ranking** na Biblioteca, com seletor exclusivo entre **Séries** e **Filmes** — os formatos nunca são misturados. Exibe todos os títulos em uma **lista vertical única**, com os 3 primeiros colocados destacados em violeta. Critérios: **nota geral** (maior primeiro) → **média dos episódios** nas séries (sem média ao final) → **última visualização/atividade recente**.
- **Temporada 0**: os especiais do TMDB são preservados, identificados como "Temporada 0 · Especiais" e exibidos **ao final** da lista de temporadas, depois das temporadas regulares.
- **Cache offline de imagens**: capas e stills são baixadas para o armazenamento do aparelho, com limite e limpeza manual pela tela de Configurações.
- **Cadastro manual**: filmes e séries sem depender de chave do TMDB, com validação de título, ano, duração e episódios.
- **Backup**: exportação compartilhável em JSON v5, importação com validação, mesclagem idempotente (incluindo o histórico de visualizações) e rollback em caso de falha.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Versão | `1.2.0` |
| Runtime | Expo SDK 58, React 19, React Native 0.88 |
| Linguagem | TypeScript (strict) |
| Navegação | Expo Router (rotas em `src/app`) |
| Persistência | `expo-sqlite` com migrações versionadas (schema v5) |
| Metadados | TMDB API v3 (opcional) |
| Arquivos | `expo-file-system`, `expo-document-picker`, `expo-sharing` |
| Imagens | Cache local de capas/stills com `expo-file-system` |
| Tema | Tokens próprios com temas claro, escuro e sistema |
| Testes | Jest + `node:sqlite` |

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
- Opcional: chave de API v3 do TMDB.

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

# build de produção (AAB para a Play Store / IPA para a App Store)
npx eas-cli@latest build --profile production --platform android
npx eas-cli@latest build --profile production --platform ios

# enviar para as lojas
npx eas-cli@latest submit --profile production --platform android
npx eas-cli@latest submit --profile production --platform ios
```

Perfis de build disponíveis em `eas.json`:

| Perfil | Uso | Saída |
| --- | --- | --- |
| `development` | Development client com Metro | APK interno |
| `preview` | Teste interno em aparelho | APK interno |
| `production` | Lojas | AAB (Android) / IPA (iOS) |

O `appVersionSource` está em `local`, então `version` em `app.json` é a fonte da versão: a release atual é **`1.2.0`**. O perfil `production` incrementa `versionCode`/`buildNumber` automaticamente a cada build.

## Chave do TMDB

A chave é **opcional**. Sem ela, o app funciona em modo manual: cadastro de títulos, temporadas e episódios, progresso, backups e todas as demais funções continuam disponíveis. Com ela, é possível pesquisar no TMDB e importar capas, sinopses, temporadas e episódios.

Existem duas formas de configurar:

### 1. Pela interface (recomendado)

Abra **Configurações → TMDB**, cole a chave de API v3 e toque em **Salvar chave**. A chave fica no banco SQLite do aparelho, nunca é enviada para outro lugar e pode ser removida a qualquer momento.

### 2. Por variável de ambiente (`.env`)

```bash
cp .env.example .env
```

No Windows (PowerShell), use:

```powershell
Copy-Item .env.example .env
```

Edite `.env`:

```env
EXPO_PUBLIC_TMDB_API_KEY=sua_chave_v3_aqui
```

A chave salva em Configurações tem prioridade sobre a variável de ambiente.

> **Segurança:** variáveis `EXPO_PUBLIC_*` são incorporadas ao bundle JavaScript. Elas **não são segredos** e podem ser extraídas de um APK/IPA. Use apenas a chave pública de API v3, nunca um token privado de leitura v4. O arquivo `.env` está no `.gitignore` e não deve ser commitado.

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
app.json                    # Configuração Expo (versão 1.2.0, splash, ícones e plugins)
eas.json                    # Perfis de build EAS (development, preview, production)
docs/BACKUP.md              # Formato e regras do backup JSON v5
assets/                     # Ícones, splash e favicon

src/
  app/                      # Rotas do Expo Router
    (tabs)/                 # Início, Biblioteca, Pesquisar, Configurações
    add.tsx                 # Cadastro manual
    preview.tsx             # Prévia/importação do TMDB
    leaderboard.tsx         # Ranking individual de séries e filmes
    movie/[id].tsx          # Detalhe de filme
    series/[id]/            # Detalhe de série
      index.tsx
      season/[seasonId].tsx # Detalhe de temporada + episódios
  components/
    layout/                 # Screen, DetailScreen, cabeçalhos
    ui/                     # Botões, inputs, chips, skeletons, diálogos…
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
    settings/               # Seções de Configurações (tema, TMDB, backup, storage)
  database/
    migrations.ts           # Schema versionado (v5)
    expoDatabase.ts         # Implementação do executor com expo-sqlite
    executor.ts             # Abstração SqlExecutor
    repositories/           # Mídia, séries/episódios, histórico, estatísticas e configurações
  features/
    library/domain/
      status.ts             # Status, labels e abas da Biblioteca
      sorting.ts            # 9 critérios de ordenação e agrupamento por status
      leaderboard.ts        # Ranking individual (séries x filmes)
      recommendations.ts    # Sugestão do dia e prateleiras inteligentes da Home
    media/domain/           # Conversão de dados do TMDB
    series/domain/          # Progresso, "em dia", sugestão de conclusão e rótulos de temporada
  hooks/                    # useAsyncData, pull-to-refresh e imagem em cache
  services/
    tmdb/                   # Cliente HTTP e hook do TMDB
    backup/                 # Exportação, validação e importação
    images/                 # Cache offline de capas/stills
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
- **Schema SQLite v5**: as migrações v1–v5 continuam preservadas e são aplicadas em ordem. A v4 introduziu `user_rating`/`notes` do título e a conversão de notas antigas de episódios para a escala de 10 pontos.
- **Sugestão para hoje e prateleiras**: são dados derivados, calculados localmente a cada carregamento da Home, sem chamadas externas. A sugestão segue a prioridade reta final → afinidade de gênero → série em andamento → planejado; prateleiras vazias nunca são exibidas.
- **Backup** mescla dados: títulos existentes mantêm o status atual e têm os episódios assistidos restaurados; filmes já existentes são ignorados e o histórico é mesclado sem duplicar o mesmo `watched_at`.

## Backup

O backup é um arquivo JSON versionado exportado pelo app (Compartilhar) e importado pelo seletor de arquivos do sistema.

- Formato: `epilog-backup`, versão `5` (`BACKUP_VERSION = 5` em `src/services/backup/types.ts`). A importação continua aceitando os formatos `1`, `2`, `3` e `4`.
- Conteúdo: biblioteca, temporadas, episódios (incluindo sinopse, still, nota de 0,1–10,0 e anotações), avaliação (`userRating`) e anotações gerais do título e histórico de visualizações com rewatches.
- Retrocompatibilidade: campos ausentes em backups antigos são normalizados para `null`. Em backups **anteriores à v4**, notas de episódios `<= 5,0` são convertidas automaticamente para a escala de 10 pontos (`valor × 2`); notas de backups v4 e v5 não são convertidas.
- Migração automática: backups v1/v2 geram o histórico inicial a partir de `watchedAt`/`completedAt`.
- Limites de segurança: 20.000 títulos, 100.000 episódios e 25 MB por arquivo.
- A importação roda em uma única transação: qualquer falha desfaz tudo.
- A mesclagem é idempotente e usa `COALESCE` nos campos de avaliação/anotações, sem apagar dados locais já preenchidos; reimportar o mesmo arquivo não duplica títulos nem eventos com o mesmo `watched_at`.

Exemplo mínimo do envelope exportado pela versão `1.2.0`:

```json
{
  "format": "epilog-backup",
  "version": 5,
  "app": "Epilog",
  "appVersion": "1.2.0",
  "exportedAt": "2026-12-09T12:00:00.000Z",
  "items": []
}
```

O formato completo, com exemplo e regras de mesclagem, está em [`docs/BACKUP.md`](docs/BACKUP.md).

## Testes

```bash
npm test
```

Estado atual: **20 suítes e 196 testes aprovados** (`npm test`).

A suíte cobre, com banco SQLite real em arquivo temporário (`node:sqlite`):

- progresso por temporada, progresso geral, próximo episódio, "Em dia" e sugestão de conclusão;
- migração v5 e migração v4 (`user_rating`/`notes`) com conversão de notas antigas de episódios para a escala de 10 pontos;
- marcação/desmarcação de episódios, temporada inteira e episódios anteriores;
- histórico de visualizações: rewatches, edição retroativa, exclusão e ressincronização de datas;
- estatísticas agregadas da biblioteca e do histórico (tempo total, contagens e status);
- atualização de metadados preservando histórico, Temporada 0 e episódios enriquecidos;
- CRUD manual de temporadas/episódios e exclusão em cascata;
- duplicidade de títulos;
- persistência após reabrir o banco;
- exportação, importação, idempotência, validação e rollback do backup v5 (incluindo migração de v1/v2/v3/v4);
- conversão de dados do TMDB (filme, série, temporada 0 e sinopses ausentes);
- rótulos/ordem de status e abas da Biblioteca;
- ordenação da biblioteca com os 9 critérios (incluindo agrupamento por status e maior nota pessoal) e leaderboard separado por tipo, com desempate pela média dos episódios;
- avaliação e anotações de títulos/episódios, incluindo validação de 0,1–10,0, média automática dos episódios e preservação no refresh do TMDB;
- datas em pt-BR: formatação, parsing `DD/MM/AAAA`, datas inválidas, `hoje`, exibição de episódios e tempo relativo;
- formatação de duração assistida (`45 min`, `12h 30min`, `3d 14h`);
- cache de imagens e cliente TMDB com `fetch` simulado (busca, fallback de idioma, erros e prioridade da chave);
- detalhes de temporada do TMDB (`getTmdbSeasonDetails`): mapeamento de episódios, sinopse no idioma original, cache da sessão e nova tentativa após falha.

Para rodar tudo de uma vez (tipos + lint + testes):

```bash
npm run verify
```

## Limitações conhecidas

- A interface foi verificada por typecheck, ESLint, testes e bundle Android (`expo export`), mas **não houve validação visual em emulador ou aparelho Android** neste ambiente (sem Android SDK/emulador).
- Os fluxos do TMDB exigem uma chave válida e conexão com a internet; sem chave, o app permanece totalmente funcional no modo manual.
- Não há sincronização em nuvem nem multiusuário: o backup JSON é o mecanismo de migração entre aparelhos.

## Privacidade

O Epilog não cria conta, não coleta telemetria e não envia sua biblioteca para servidores. As únicas requisições externas são para a API do TMDB (quando configurada) e para o CDN de imagens do TMDB. Seus dados ficam no SQLite local; exporte backups regularmente antes de trocar de aparelho ou desinstalar o app.

## Atribuição TMDB

O Epilog usa a API do TMDB e imagens servidas pelo CDN do TMDB. O projeto não é afiliado, endossado ou certificado pelo TMDB.

Pelos [termos de atribuição do TMDB](https://developer.themoviedb.org/docs/faq), uma aplicação que usa a API deve:

- exibir, em local de destaque e na seção **Sobre** ou **Créditos**, o aviso:
  > This product uses the TMDB API but is not endorsed or certified by TMDB.
  >
  > Este produto usa a API do TMDB, mas não é endossado ou certificado pelo TMDB.
- usar um dos [logotipos oficiais aprovados](https://www.themoviedb.org/about/logos-attribution), sem alterar cor, proporção, rotação ou espelhamento;
- manter o logotipo do TMDB menos proeminente que a marca do Epilog, sem sugerir endosso;
- linkar para <https://www.themoviedb.org>.

A tela **Configurações → Sobre o Epilog** já exibe o aviso e o link. O logotipo oficial ainda precisa ser incluído nessa seção antes de uma distribuição pública nas lojas.

O uso da API é gratuito para projetos não comerciais, desde que haja atribuição. Uso comercial exige contato com o TMDB (`sales@themoviedb.org`).

## Licença

Distribuído sob a licença [MIT](LICENSE).

Copyright (c) 2026 Wagner Augusto da Silva Junior.

Os dados, imagens, logotipos e marcas do TMDB pertencem ao TMDB e não são cobertos pela licença MIT deste projeto.

