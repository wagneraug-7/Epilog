# Epilog

Diário pessoal de filmes e séries para Android e iOS, construído com Expo + React Native + TypeScript. Todos os dados ficam no aparelho, em um banco SQLite local, e podem ser exportados em um backup JSON.

## Índice

- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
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

- **Início**: séries em andamento, próximos episódios já exibidos e títulos adicionados recentemente.
- **Biblioteca**: lista completa com busca local por título/título original, filtros por tipo e status, contadores e estados de carregamento, erro e vazio.
- **Pesquisar**: busca real no TMDB (filmes e séries), filtro por tipo, prévia dos detalhes e importação com temporadas e episódios.
- **Configurações**: tema escuro/claro/sistema, chave do TMDB (salvar, testar e remover), exportação e importação de backup, contadores da biblioteca e informações do app.
- **Filmes**: detalhe com capa, sinopse, gêneros, duração, status, marcação como assistido e exclusão.
- **Séries**: progresso geral e por temporada, "Em dia", próximo episódio, sugestão de conclusão, atualização de metadados do TMDB, exclusão e gerenciamento manual de temporadas e episódios.
- **Temporadas**: lista de episódios com marcação individual, marcação da temporada inteira, "marcar anteriores", datas de exibição e edição manual de episódios.
- **Cadastro manual**: filmes e séries sem depender de chave do TMDB, com validação de título, ano, duração e episódios.
- **Backup**: exportação compartilhável, importação com validação, mesclagem sem desmarcar episódios assistidos e rollback em caso de falha.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Runtime | Expo SDK 58, React 19, React Native 0.88 |
| Linguagem | TypeScript (strict) |
| Navegação | Expo Router (rotas em `src/app`) |
| Persistência | `expo-sqlite` com migrações versionadas |
| Metadados | TMDB API v3 (opcional) |
| Arquivos | `expo-file-system`, `expo-document-picker`, `expo-sharing` |
| Testes | Jest + `node:sqlite` |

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
npx eas-cli@latest build --profile preview --platform android
```

Perfis de build disponíveis em `eas.json`: `development`, `preview` e `production`.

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
src/
  app/                      # Rotas do Expo Router
    (tabs)/                 # Início, Biblioteca, Pesquisar, Configurações
    add.tsx                 # Cadastro manual
    preview.tsx             # Prévia/importação do TMDB
    movie/[id].tsx          # Detalhe de filme
    series/[id]/            # Detalhe de série e temporadas
  components/
    layout/                 # Screen, DetailScreen, cabeçalhos
    ui/                     # Botões, inputs, chips, skeletons, diálogos…
    media/                  # Cards e linhas de mídia
    forms/                  # Seletor de status
  database/
    migrations.ts           # Schema versionado (v1)
    expoDatabase.ts         # Implementação do executor com expo-sqlite
    executor.ts             # Abstração SqlExecutor
    repositories/           # Mídia, séries/episódios e configurações
  features/
    library/domain/         # Status e labels
    media/domain/           # Conversão de dados do TMDB
    series/domain/          # Progresso, "em dia" e sugestão de conclusão
  hooks/                    # useAsyncData e pull-to-refresh
  services/
    tmdb/                   # Cliente HTTP e hook do TMDB
    backup/                 # Exportação, validação e importação
  state/                    # Evento global de versão da biblioteca
  theme/                    # Tokens e ThemeProvider
  types/                    # Modelos de domínio
  utils/                    # Datas, formatação e URLs
```

## Regras de negócio

- **Status**: `PLANNED` (planejado), `WATCHING` (assistindo), `COMPLETED` (concluído), `PAUSED` (pausado) e `DROPPED` (abandonado).
- **"Em dia"** é derivado: significa que todos os episódios já exibidos foram assistidos. Não é um status persistido.
- **Conclusão de série** nunca é automática. Quando a produção está encerrada e todos os episódios foram vistos, o app apenas sugere a conclusão.
- **Episódios futuros** continuam contando no progresso total, mas não bloqueiam o "Em dia" nem o próximo episódio.
- **Duplicidade**: títulos do TMDB são únicos por `tmdb_id` + tipo; títulos manuais são únicos por título normalizado + ano + tipo.
- **Atualização de metadados** adiciona temporadas/episódios novos e remove apenas episódios não assistidos que sumiram do TMDB; nunca apaga histórico assistido.
- **Backup** mescla dados: títulos existentes mantêm o status atual e têm os episódios assistidos restaurados; filmes já existentes são ignorados.

## Backup

O backup é um arquivo JSON versionado exportado pelo app (Compartilhar) e importado pelo seletor de arquivos do sistema.

- Formato: `epilog-backup`, versão `1`.
- Limites de segurança: 20.000 títulos, 100.000 episódios e 25 MB por arquivo.
- A importação roda em uma única transação: qualquer falha desfaz tudo.
- A validação é estrita e rejeita arquivos com campos inválidos antes de escrever no banco.

O formato completo, com exemplo e regras de mesclagem, está em [`docs/BACKUP.md`](docs/BACKUP.md).

## Testes

```bash
npm test
```

A suíte cobre, com banco SQLite real em arquivo temporário (`node:sqlite`):

- progresso por temporada, progresso geral, próximo episódio, "Em dia" e sugestão de conclusão;
- marcação/desmarcação de episódios, temporada inteira e episódios anteriores;
- atualização de metadados preservando histórico;
- CRUD manual de temporadas/episódios e exclusão em cascata;
- duplicidade de títulos;
- persistência após reabrir o banco;
- exportação, importação, idempotência, validação e rollback do backup;
- cliente TMDB com `fetch` simulado: busca, fallback de idioma, erros e prioridade da chave.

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

