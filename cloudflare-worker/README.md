# Proxy público do TMDB (Cloudflare Worker)

Este Worker permite que o Epilog consulte a API do TMDB sem que cada pessoa precise criar uma conta ou informar uma chave. A chave fica guardada como segredo no Cloudflare e nunca é enviada ao aplicativo.

## O que o Worker faz

- Aceita apenas `GET` (e `OPTIONS` para CORS) nas rotas permitidas:
  - `/3/search/movie`
  - `/3/search/tv`
  - `/3/movie/*`
  - `/3/tv/*`
  - `/3/trending/*`
  - `/3/discover/*`
- Responde `405` para métodos diferentes de `GET` e `403` para qualquer outra rota.
- Injeta `api_key` a partir do segredo `TMDB_API_KEY`.
- Guarda respostas bem-sucedidas no cache de borda do Cloudflare por 12 horas (`Cache-Control: public, max-age=43200`).
- Devolve os headers de CORS necessários para o aplicativo e para testes no navegador.

## Pré-requisitos

- Conta gratuita no Cloudflare.
- Chave de API v3 do TMDB ([themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)).
- Node.js 20 ou superior.

## Deploy

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler secret put TMDB_API_KEY
npx wrangler deploy
```

No comando `secret put`, cole a chave v3 quando o terminal solicitar. O Wrangler mostra a URL pública do Worker ao final do deploy, no formato:

```text
https://epilog-tmdb-proxy.SEU_SUBDOMINIO.workers.dev
```

## Conectar o aplicativo

Defina a URL do Worker nas variáveis públicas do build:

```env
EXPO_PUBLIC_TMDB_PROXY_URL=https://epilog-tmdb-proxy.SEU_SUBDOMINIO.workers.dev
```

No Windows (PowerShell):

```powershell
Copy-Item ..\.env.example ..\.env
# edite ..\.env e preencha EXPO_PUBLIC_TMDB_PROXY_URL
```

Depois reinicie o Metro (`npx expo start --clear`) ou refaça o build EAS. Como a variável é `EXPO_PUBLIC_*`, ela é incorporada ao bundle JavaScript.

## Desenvolvimento local

Crie manualmente um arquivo `cloudflare-worker/.dev.vars` com o conteúdo:

```env
TMDB_API_KEY=sua_chave_v3_aqui
```

Depois execute:

```bash
cd cloudflare-worker
npx wrangler dev
```

O arquivo `.dev.vars` fica no `.gitignore` e não deve ser commitado.

## Teste rápido

```bash
curl "https://epilog-tmdb-proxy.SEU_SUBDOMINIO.workers.dev/3/search/movie?query=matrix&language=pt-BR"
```

Uma rota fora da lista deve retornar `403`:

```bash
curl -i "https://epilog-tmdb-proxy.SEU_SUBDOMINIO.workers.dev/3/configuration"
```

## Segurança

- A chave do TMDB existe apenas como segredo do Worker; ela não aparece no APK, no bundle JavaScript nem no repositório.
- O proxy não recebe nem armazena dados da biblioteca do usuário. Ele apenas repassa parâmetros de consulta públicos ao TMDB e devolve a resposta.
- Se uma chave pessoal for salva em **Configurações → Configuração Avançada**, o aplicativo passa a usar a API do TMDB diretamente e deixa de chamar o proxy.
- Para revogar o acesso, troque o segredo com `npx wrangler secret put TMDB_API_KEY` ou remova o Worker com `npx wrangler delete`.
