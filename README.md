# Epilog

Diário pessoal de filmes e séries para Android e iOS, construído com Expo + React Native + TypeScript. Todos os dados ficam no aparelho, em um banco SQLite local, e podem ser exportados em um backup JSON.

**Versão atual: `1.1.0`** · schema SQLite v3 · backup JSON v3.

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

- **Início**: séries em andamento, próximos episódios já exibidos, títulos adicionados recentemente e uma timeline de "Assistidos recentemente" com todos os eventos do histórico.
- **Biblioteca**: lista completa com busca local por título/título original, filtros por tipo e status, contadores, estados de carregamento, erro e vazio, além de um painel de estatísticas colapsável (tempo total assistido, filmes e episódios vistos, resumo por status).
- **Histórico cronológico**: cada visualização de filme ou episódio fica registrada em `watch_history`, com data editável, suporte a rewatches e exclusão individual; a exclusão desfaz a marcação do episódio e ressincroniza `last_watched_at`/`completed_at`.
- **Pesquisar**: busca real no TMDB (filmes e séries), filtro por tipo, prévia dos detalhes e importação com temporadas e episódios.
- **Configurações**: tema escuro/claro/sistema, chave do TMDB (salvar, testar e remover), exportação e importação de backup, gestão do cache de imagens (tamanho e limpeza), contadores da biblioteca e informações do app.
- **Filmes**: detalhe com capa, sinopse, gêneros, duração, status, marcação como assistido, histórico de visualizações e exclusão.
- **Séries**: progresso geral e por temporada, "Em dia", próximo episódio, sugestão de conclusão, atualização de metadados do TMDB, exclusão e gerenciamento manual de temporadas e episódios.
- **Temporadas**: lista de episódios com still, sinopse, nota, anotações pessoais, marcação individual, marcação da temporada inteira, "marcar anteriores", datas de exibição e edição manual.
- **Episódios enriquecidos**: sinopse, imagem (still) com cache offline, nota da comunidade e campo de anotações do usuário, tudo editável.
- **Temporada 0**: os especiais do TMDB são preservados, identificados como "Temporada 0 · Especiais" e ordenados antes das temporadas regulares.
- **Cache offline de imagens**: capas e stills são baixadas para o armazenamento do aparelho, com limite e limpeza manual pela tela de Configurações.
- **Cadastro manual**: filmes e séries sem depender de chave do TMDB, com validação de título, ano, duração e episódios.
- **Backup**: exportação compartilhável em JSON v3, importação com validação, mesclagem idempotente (incluindo o histórico de visualizações) e rollback em caso de falha.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Versão | `1.1.0` (Android `versionCode` 2 · iOS `buildNumber` 2) |
| Runtime | Expo SDK 58, React 19, React Native 0.88 |
| Linguagem | TypeScript (strict) |
| Navegação | Expo Router (rotas em `src/app`) |
| Persistência | `expo-sqlite` com migrações versionadas (schema v3) |
| Metadados | TMDB API v3 (opcional) |
| Arquivos | `expo-file-system`, `expo-document-picker`, `expo-sharing` |
| Imagens | Cache local de capas/stills com `expo-file-system` |
| Tema | Tokens próprios com temas claro, escuro e sistema |
| Testes | Jest + `node:sqlite` |

## Identidade visual

O Epilog usa um tema escuro profundo em azul-petróleo, com destaque em turquesa, e um tema claro equivalente em verde-petróleo. A paleta substitui a identidade anterior e é aplicada de forma consistente em telas, splash, ícone adaptativo e componentes de avaliação.

| Elemento | Tema escuro | Tema claro |
| --- | --- | --- |
| Fundo | `#032225` | `#F2F7F6` |
| Superfícies / cards | `#073136` / `#0B3F46` | `#FFFFFF` / `#E3EFEE` |
| Bordas | `#114E56` | `#CBE0DE` |
| Texto principal | `#F1F5F9` | `#08282B` |
| Texto secundário | `#94B4B8` | `#2F5A5D` |
| Destaque, links e estrelas | `#2DD4BF` | `#0F766E` |
| Destaque suave | `rgba(45, 212, 191, 0.16)` | `rgba(15, 118, 110, 0.12)` |

Os tokens ficam em `src/theme/tokens.ts` e o seletor **Claro / Escuro / Sistema** em Configurações. O splash e o ícone adaptativo usam `#032225` como fundo.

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

O `appVersionSource` está em `local`, então `version` em `app.json` é a fonte da versão: a release atual é **`1.1.0`** (`versionCode` 2 / `buildNumber` 2). O perfil `production` incrementa `versionCode`/`buildNumber` automaticamente a cada build.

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
app.json                    # Configuração Expo (versão 1.1.0, splash, ícones e plugins)
eas.json                    # Perfis de build EAS (development, preview, production)
docs/BACKUP.md              # Formato e regras do backup JSON v3
assets/                     # Ícones, splash e favicon

src/
  app/                      # Rotas do Expo Router
    (tabs)/                 # Início, Biblioteca, Pesquisar, Configurações
    add.tsx                 # Cadastro manual
    preview.tsx             # Prévia/importação do TMDB
    movie/[id].tsx          # Detalhe de filme
    series/[id]/            # Detalhe de série
      index.tsx
      season/[seasonId].tsx # Detalhe de temporada + episódios
  components/
    layout/                 # Screen, DetailScreen, cabeçalhos
    ui/                     # Botões, inputs, chips, skeletons, diálogos…
    media/                  # Cards, listas, histórico, estatísticas e sheets
    forms/                  # Seletor de status
    settings/               # Seções de Configurações (tema, TMDB, backup, storage)
  database/
    migrations.ts           # Schema versionado (v3)
    expoDatabase.ts         # Implementação do executor com expo-sqlite
    executor.ts             # Abstração SqlExecutor
    repositories/           # Mídia, séries/episódios, histórico, estatísticas e configurações
  features/
    library/domain/         # Status e labels
    media/domain/           # Conversão de dados do TMDB
    series/domain/          # Progresso, "em dia", sugestão de conclusão e rótulos de temporada
  hooks/                    # useAsyncData, pull-to-refresh e imagem em cache
  services/
    tmdb/                   # Cliente HTTP e hook do TMDB
    backup/                 # Exportação, validação e importação
    images/                 # Cache offline de capas/stills
  state/                    # Evento global de versão da biblioteca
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
- **Backup** mescla dados: títulos existentes mantêm o status atual e têm os episódios assistidos restaurados; filmes já existentes são ignorados e o histórico é mesclado sem duplicar o mesmo `watched_at`.

## Backup

O backup é um arquivo JSON versionado exportado pelo app (Compartilhar) e importado pelo seletor de arquivos do sistema.

- Formato: `epilog-backup`, versão `3` (a importação também aceita os formatos `1` e `2`).
- Conteúdo: biblioteca, temporadas, episódios (incluindo sinopse, still, nota e anotações) e histórico de visualizações com rewatches.
- Migração automática: backups v1/v2 geram o histórico inicial a partir de `watchedAt`/`completedAt`.
- Limites de segurança: 20.000 títulos, 100.000 episódios e 25 MB por arquivo.
- A importação roda em uma única transação: qualquer falha desfaz tudo.
- A mesclagem é idempotente: reimportar o mesmo arquivo não duplica títulos nem eventos com o mesmo `watched_at`.

Exemplo mínimo do envelope exportado pela versão `1.1.0`:

```json
{
  "format": "epilog-backup",
  "version": 3,
  "app": "Epilog",
  "appVersion": "1.1.0",
  "exportedAt": "2026-12-02T12:00:00.000Z",
  "items": []
}
```

O formato completo, com exemplo e regras de mesclagem, está em [`docs/BACKUP.md`](docs/BACKUP.md).

## Testes

```bash
npm test
```

A suíte cobre, com banco SQLite real em arquivo temporário (`node:sqlite`):

- progresso por temporada, progresso geral, próximo episódio, "Em dia" e sugestão de conclusão;
- marcação/desmarcação de episódios, temporada inteira e episódios anteriores;
- histórico de visualizações: rewatches, edição retroativa, exclusão e ressincronização de datas;
- estatísticas agregadas da biblioteca e do histórico (tempo total, contagens e status);
- atualização de metadados preservando histórico, Temporada 0 e episódios enriquecidos;
- CRUD manual de temporadas/episódios e exclusão em cascata;
- duplicidade de títulos;
- persistência após reabrir o banco;
- exportação, importação, idempotência, validação e rollback do backup v3 (incluindo migração de v1/v2);
- conversão de dados do TMDB (filme, série, temporada 0 e sinopses ausentes);
- rótulos/ordem de status e abas da Biblioteca;
- datas em pt-BR: formatação, parsing `DD/MM/AAAA`, datas inválidas, `hoje`, exibição de episódios e tempo relativo;
- formatação de duração assistida (`45 min`, `12h 30min`, `3d 14h`);
- cache de imagens e cliente TMDB com `fetch` simulado (busca, fallback de idioma, erros e prioridade da chave).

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

