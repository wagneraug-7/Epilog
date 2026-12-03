# Formato de backup do Epilog

O Epilog exporta a biblioteca completa em um único arquivo JSON, pensado para ser legível, versionado e seguro para importar.

## Estrutura do arquivo

```json
{
  "format": "epilog-backup",
  "version": 3,
  "app": "Epilog",
  "appVersion": "1.1.0",
  "exportedAt": "2026-12-01T12:00:00.000Z",
  "items": [
    {
      "tmdbId": 1399,
      "mediaType": "series",
      "title": "A Guerra dos Tronos",
      "originalTitle": "Game of Thrones",
      "overview": "…",
      "posterPath": "/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg",
      "releaseYear": 2011,
      "genres": ["Drama", "Fantasia"],
      "runtime": 60,
      "status": "WATCHING",
      "productionStatus": "Ended",
      "totalSeasons": 8,
      "isManual": false,
      "dateAdded": "2026-11-20T18:12:00.000Z",
      "completedAt": null,
      "lastActivityAt": "2026-11-30T21:40:00.000Z",
      "lastWatchedAt": "2026-11-30T21:40:00.000Z",
      "metadataUpdatedAt": "2026-11-25T10:00:00.000Z",
      "seasons": [
        {
          "seasonNumber": 1,
          "tmdbId": 3624,
          "name": "Temporada 1",
          "overview": "…",
          "airDate": "2011-04-17",
          "posterPath": "/…jpg",
          "episodes": [
            {
              "episodeNumber": 1,
              "tmdbId": 63056,
              "name": "Winter Is Coming",
              "overview": "…",
              "airDate": "2011-04-17",
              "runtime": 62,
              "stillPath": "/…jpg",
              "userRating": 4.5,
              "notes": "Revi este episódio com a família.",
              "watched": true,
              "watchedAt": "2026-11-21T20:10:00.000Z",
              "watchHistory": [
                {
                  "watchedAt": "2026-11-21T20:10:00.000Z",
                  "createdAt": "2026-11-21T20:10:00.000Z"
                },
                {
                  "watchedAt": "2026-11-28T19:45:00.000Z",
                  "createdAt": "2026-11-28T19:45:00.000Z"
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

## Campos obrigatórios no topo

| Campo | Regra |
| --- | --- |
| `format` | Deve ser exatamente `epilog-backup`. |
| `version` | Inteiro; versões suportadas: `1` (legado), `2` e `3` (atual). |
| `app` | Deve ser `Epilog`. |
| `appVersion` | String com a versão do app que exportou. |
| `exportedAt` | Data/hora ISO 8601 da exportação. |
| `items` | Lista de títulos; pode ser vazia. |

## Título (`items[]`)

| Campo | Tipo | Observações |
| --- | --- | --- |
| `tmdbId` | número ou `null` | Presente em títulos importados do TMDB. |
| `mediaType` | `movie` ou `series` | — |
| `title` | string não vazia | — |
| `originalTitle` | string ou `null` | — |
| `overview` | string ou `null` | — |
| `posterPath` | string ou `null` | Caminho do TMDB ou URL completa. |
| `releaseYear` | inteiro ou `null` | — |
| `genres` | lista de strings | — |
| `runtime` | inteiro ou `null` | Minutos. |
| `status` | `PLANNED`, `WATCHING`, `COMPLETED`, `PAUSED`, `DROPPED` | — |
| `productionStatus` | string ou `null` | Situação da produção no TMDB. |
| `totalSeasons` | inteiro ou `null` | — |
| `isManual` | booleano | — |
| `dateAdded` | data ISO | — |
| `completedAt` | data ISO ou `null` | — |
| `lastActivityAt` | data ISO | — |
| `lastWatchedAt` | data ISO ou `null` | — |
| `metadataUpdatedAt` | data ISO ou `null` | — |
| `seasons` | lista de temporadas | Ignorada/o vazia para filmes. |
| `watchHistory` | lista de visualizações | Filmes, v3+. Ver seção abaixo. |

## Temporada (`seasons[]`)

| Campo | Tipo |
| --- | --- |
| `seasonNumber` | inteiro (0 = especiais) |
| `tmdbId` | número ou `null` |
| `name` | string ou `null` |
| `overview` | string ou `null` |
| `airDate` | `AAAA-MM-DD` ou `null` |
| `posterPath` | string ou `null` |
| `episodes` | lista de episódios |

## Episódio (`episodes[]`)

| Campo | Tipo |
| --- | --- |
| `episodeNumber` | inteiro maior que zero |
| `tmdbId` | número ou `null` |
| `name` | string ou `null` |
| `overview` | string ou `null` |
| `airDate` | `AAAA-MM-DD` ou `null` |
| `runtime` | inteiro ou `null` |
| `stillPath` | string ou `null` |
| `userRating` | número ou `null` (0,5 a 5,0; opcional em backups v1) |
| `notes` | string ou `null` (opcional em backups v1) |
| `watched` | booleano |
| `watchedAt` | data ISO ou `null` (obrigatória quando `watched` for `true`) |
| `watchHistory` | lista de visualizações (v3+). Ver seção abaixo. |

## Histórico de visualizações (`watchHistory[]`)

A partir da versão **3**, o backup inclui o histórico completo de visualizações e rewatches:

- em `items[]` para **filmes** (`episode_id` nulo no banco);
- em `episodes[]` para **séries**.

Cada item da lista é um objeto:

| Campo | Tipo | Observações |
| --- | --- | --- |
| `watchedAt` | string não vazia | Data/hora ISO 8601 da visualização. |
| `createdAt` | string ou `null` (opcional) | Data/hora em que a entrada foi registrada. |

O histórico é exportado em ordem cronológica. Na importação, entradas com o mesmo `watchedAt` para o mesmo filme/episódio são ignoradas, garantindo idempotência.

Backups **v1** e **v2** não possuem esse campo. Nesses casos, a importação gera automaticamente a visualização inicial:

- episódios com `watched: true` usam `watchedAt`;
- filmes com `status: "COMPLETED"` usam `completedAt`.

Backups **v1** não possuem `userRating` nem `notes`; a importação os trata como `null`. Backups **v2** podem trazer os dois campos.

## Limites de segurança

- Máximo de **20.000 títulos**.
- Máximo de **100.000 episódios** no total.
- Máximo de **25 MB** por arquivo.
- Datas fora do padrão ISO, status desconhecidos, campos com tamanho excessivo ou tipos errados fazem a importação ser rejeitada antes de qualquer escrita.

## Regras de importação

1. O arquivo é validado por completo; se algo estiver inválido, nada é importado.
2. Toda a importação ocorre em uma única transação. Se qualquer título falhar no meio do processo, o banco volta ao estado anterior.
3. **Filmes já existentes** na biblioteca não são duplicados; metadados ausentes são preenchidos e o histórico de visualizações é mesclado.
4. **Séries já existentes** são mescladas:
   - o status atual do título **não** é sobrescrito;
   - temporadas e episódios ausentes são criados;
   - episódios marcados como assistidos no backup são marcados como assistidos (com a data original), mas **nunca** desmarcam um episódio já assistido;
   - `userRating` e `notes` são importados para episódios novos; em episódios existentes, o backup apenas **preenche campos vazios**, preservando avaliação e anotações já gravadas no aparelho;
   - anotações de data de exibição e metadados ausentes são preenchidas quando possível.
5. **Histórico de visualizações**:
   - backups v3 restauram as entradas de `watchHistory` de filmes e episódios;
   - entradas idênticas (`watchedAt` já existente para o mesmo filme/episódio) são ignoradas, sem duplicar rewatches;
   - backups v1/v2 geram a visualização inicial a partir de `watchedAt` (episódios) ou `completedAt` (filmes concluídos).
6. A importação é **idempotente**: importar o mesmo backup duas vezes não duplica nem altera o resultado, inclusive no histórico.

## Boas práticas

- Exporte um backup antes de trocar de aparelho, desinstalar o app ou atualizar metadados em massa.
- Guarde o arquivo em local seguro: ele contém todo o seu histórico.
- Não edite o JSON manualmente sem manter os campos obrigatórios e os tipos acima.
