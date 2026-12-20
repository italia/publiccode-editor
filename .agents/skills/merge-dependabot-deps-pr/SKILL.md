---
name: merge-dependabot-deps-pr
description: Lavora le PR aperte di Dependabot con prefisso "build(deps):" - dipendenze di produzione, GitHub Actions e moduli Go del validatore WASM. Instrada le verifiche in base all'ecosistema toccato dalla PR, poi rebase, build, test, squash merge e cancellazione dei branch. Usala quando l'utente chiede di processare, verificare o mergiare le PR build(deps) o i bump di dipendenze di produzione.
---

# Merge delle PR `build(deps):` di Dependabot

Gemella di `merge-dependabot-dev-deps-pr` (che copre `build(deps-dev):`), ma **non è la stessa
procedura con un filtro diverso**: qui le dipendenze finiscono nell'artefatto che gira in
produzione, e le PR arrivano da tre ecosistemi che richiedono verifiche diverse.

## Perché serve più cautela che con `deps-dev`

- Una dev dependency rotta fa fallire la build, e te ne accorgi subito. Una **dipendenza di
  produzione** rotta può buildare benissimo e sbagliare a runtime, nel browser dell'utente.
  Build verde ≠ codice corretto: qui servono anche `lint` e `test`, e per i pacchetti core
  una prova reale dell'app.
- L'ecosistema npm **non è configurato** in `.github/dependabot.yml` (che dichiara solo
  `github-actions` e `gomod`). Le PR npm `build(deps):` che vedi sono quindi
  **security update** aperti da Dependabot sugli alert di sicurezza del repo: hanno
  priorità, non rimandarle alla leggera. Dillo all'utente quando ne trovi una.

## Argomento

Filtro sul prefisso del titolo. Default: `build(deps):`.

Selezione delle PR in scope, in ordine di numero crescente:

```sh
gh pr list --state open --limit 100 \
  --json number,title,headRefName,author,isDraft,files \
  --jq 'sort_by(.number)[]
        | select(.author.login == "app/dependabot")
        | select(.isDraft | not)
        | select(.title | startswith("build(deps):"))
        | "#\(.number) \(.title)\n    files: \([.files[].path] | join(", "))"'
```

**Il filtro sull'autore è obbligatorio**, non decorativo: in questo repo esistono PR umane
che iniziano per `build(deps):` (es. #622 "remove unused deps.", un draft con modifiche a
`src/`). Non toccarle mai. Escludi sempre anche i draft.

Mostra l'elenco all'utente prima di partire, con l'ecosistema riconosciuto per ciascuna.

## Instradamento per ecosistema

Guarda **quali file tocca la PR** e applica il percorso giusto. Non applicare
meccanicamente `npm run build` a tutto: su una PR di GitHub Actions non dimostra nulla.

### A. Dipendenza npm di produzione — tocca `package.json` e/o `package-lock.json`

Esempi storici: `js-yaml`, `@xmldom/xmldom`, `postcss`, `uuid`, `bootstrap-italia`.

```sh
npm i
rm -rf dist
npm run build
npm run lint
npm run test
```

**Tutti e quattro**, non solo la build: `npm run test` è ciò che intercetta le regressioni
nei helper puri di `src/app/` (adapter, serializer, linter, semver, utils YAML/URL).

Se il pacchetto è **core per il runtime** — `js-yaml` (parsing/serializzazione di tutto il
publiccode.yml), `design-react-kit`/`bootstrap-italia` (l'intera UI), `@uiw/react-md-editor`,
`react*` — la build non basta: **prova l'app davvero** (skill `run`, oppure
`npm run preview` dopo la build) e verifica il giro completo import → edit → preview YAML.
Segnala all'utente cosa hai provato.

Se la PR tocca anche `package.json` (non solo il lock) sta cambiando un **range dichiarato**:
riporta il diff del range all'utente, è una modifica più invasiva di un semplice bump del lock.

### B. GitHub Actions — tocca `.github/workflows/*.yml`

`npm i` e `npm run build` **non dimostrano niente**: il codice dell'app non cambia. Qui:

1. Leggi il diff: `gh pr diff <N>`
2. Per un bump **major** dell'action, leggi le release notes upstream e cerca breaking
   change (input rinominati, runtime Node cambiato, output diversi).
3. La verifica reale è la CI stessa: `.github/workflows/test.yml` gira su ogni PR.
4. **Attenzione alle action che toccano il rilascio** — `googleapis/release-please-action`,
   `italia/publiccode-parser-action`: leggi `RELEASE.md` e la sezione Releases di
   AGENTS.md prima di mergiare. Un major di release-please può rompere silenziosamente il
   bump di `publiccode.yml` (i commenti `# x-release-please-version` /
   `# x-release-please-date`) o l'apertura della release PR, e te ne accorgi solo al
   rilascio successivo. Su questi, **chiedi conferma all'utente invece di auto-mergiare.**

### C. Modulo Go del validatore WASM — tocca `src/wasm/go.mod` o `src/wasm/go.sum`

Esempi storici: `github.com/italia/publiccode-parser-go/v5`, `golang.org/x/crypto`,
`golang.org/x/net`.

```sh
npm run build:wasm     # go build -> public/main.wasm
npm run build
npm run test
```

Vincoli specifici di questo confine (vedi AGENTS.md, sezione "WASM validator boundary"):

- `src/wasm/main.go` e `src/app/validator.ts` sono **le due metà dello stesso confine**. Se
  il bump cambia la firma o la forma di ritorno di `IsPublicCodeYmlValid(yaml, branch, baseUrl)`,
  va aggiornato anche il lato JS. Un bump di `publiccode-parser-go` che compila non
  garantisce che il parsing lato JS sia ancora corretto.
- Un bump di `publiccode-parser-go` può portare **una nuova versione dello standard
  publiccode.yml**. La versione supportata è scritta in due posti che devono restare
  allineati: `publiccodeYml.latestVersion` in `package.json` e `LATEST_VERSION` in
  `src/app/contents/publiccode.ts`. `src/app/contents/publiccode.spec.ts` fallisce se
  divergono — **per questo `npm run test` qui non è opzionale.**
- Dopo la build, prova una validazione vera nell'app (skill `run`): il WASM è l'unico pezzo
  che nessun test unitario copre.

## Regola sui major: non auto-mergiare

Se il bump attraversa un **major** (`4.x → 5.x`), oppure tocca `package.json`, oppure è una
action del rilascio: **fermati, riassumi il rischio all'utente e chiedi conferma prima del
merge**, anche con build e CI verdi. Per i patch/minor di dipendenze non-core, procedi come
per `deps-dev`.

## Pre-flight (una volta sola)

```sh
go version && node -v && npm -v && gh auth status
git checkout main && git pull --ff-only origin main
npm i && rm -rf dist && npm run build     # build di baseline
```

Se la baseline fallisce, **fermati**: l'ambiente è rotto e ogni fallimento successivo
sarebbe indistinguibile da un problema della PR.

Contesto d'ambiente: `npm run build` esegue `prebuild` → `build:wasm` (serve **Go** sul
PATH) + `build:licenses` (serve rete verso `spdx.org`). Gli output sono gitignored
(`public/main.wasm`, `public/wasm_exec.js`, `src/generated/`, `dist/`). Nessun `.env`
necessario. Merge in **squash**, per lo storico lineare `… (#NNN)` e i Conventional Commits
letti da release-please. Il repo ha `delete_branch_on_merge: true`. **CodeQL riporta
`NEUTRAL` (bucket `skipping`): non è un fallimento.**

## Ciclo per ogni PR

Una PR per volta: ogni merge invalida il `package-lock.json` (o il `go.sum`) delle altre.

### 1. Rebase

```sh
BEFORE=$(git ls-remote --heads origin <branch> | cut -f1)
gh pr comment <N> --body "@dependabot rebase"
```

Attendi con un loop **in background** (`run_in_background: true`, poll 20s, timeout 15 min)
che esca al primo tra: SHA remoto diverso da `$BEFORE`, nuovo commento di `dependabot`,
oppure PR non più `OPEN`. Niente `sleep` in foreground: è bloccato dall'harness.

**Due trappole già incontrate sul campo:**

1. `gh pr view --json headRefOid` è **cachato e resta indietro di minuti** dopo il
   force-push. Usa il ref remoto, che è autoritativo e immediato:
   `git ls-remote --heads origin <branch> | cut -f1`
2. `git ls-remote` può fallire in modo transitorio e restituire **output vuoto**: vuoto
   **non** significa "branch cancellato". Controlla il codice d'uscita, ignora gli errori, e
   concludi che il branch è sparito solo dopo ≥3 letture vuote consecutive *confermate* da
   `gh pr view <N> --json state` diverso da `OPEN`. Senza questa guardia salti PR buone.

Dependabot può rispondere chiudendo la PR (*"Looks like X is up-to-date now, so this is no
longer needed"*): è legittimo, spesso perché un merge precedente ha già portato la versione.
**Verificalo nel lockfile** prima di riportarlo come fatto.

### 2. Checkout locale

```sh
git fetch --force origin <branch>        # --force: il rebase è un force-push
git checkout -B <branch> FETCH_HEAD
git rev-parse HEAD                       # deve coincidere con l'head della PR
```

### 3. Verifiche dell'ecosistema

Applica il percorso A, B o C della sezione "Instradamento". Poi `git status --porcelain`:
se `npm i` ha riscritto `package-lock.json`, segnalalo e ripristina con
`git restore package-lock.json`.

### 4a. Verde → attendi la CI, poi mergia

```sh
gh pr checks <N> --json name,bucket,state
```

Verde = nessun bucket `fail`/`cancel` e nessuno `pending` (`skipping` è ok: è CodeQL).
Se la regola sui major si applica, **chiedi conferma prima**.

```sh
gh pr merge <N> --squash --delete-branch
```

### 4b. Rosso → stop su quella PR

**Non mergiare.** Notifica con numero PR, dipendenza, comando fallito ed estratto
dell'output. Torna su `main` ma **lascia in piedi il branch locale** per l'ispezione, dillo
nel report, e passa alla PR successiva.

### 5. Pulizia

```sh
git checkout main && git pull --ff-only origin main
git branch -D <branch>
git ls-remote --heads origin <branch>     # deve essere vuoto
git push origin --delete <branch>         # solo se è ancora lì
git fetch --prune origin
```

## Regole di stop (non negoziabili)

- **Mai** mergiare se build, lint, test o CI non sono verdi.
- **Mai** auto-mergiare un major, una PR che tocca `package.json`, o una action del
  processo di rilascio: chiedi conferma.
- **Mai** toccare PR non di `app/dependabot`, né i draft.
- **Mai** committare o pushare su `main`, **mai** `--force` verso `origin`.
- **Mai** risolvere a mano i conflitti di una PR di Dependabot: è compito suo.
- **Mai** riprovare a forzare un merge che GitHub ha rifiutato.

## Fatti già verificati su questo repo (non riscoprirli)

- `patches/js-yaml+3.14.0.patch` è **codice morto**: lo script è `_postinstall` (con
  underscore), che npm non esegue mai, e il lock ha js-yaml 3.15.0 transitivo, non 3.14.0.
  Un bump di js-yaml **non** deve preoccuparsi di questa patch.
- `js-yaml` è una dipendenza di produzione diretta (`^4.3.1`) ed è il cuore dell'app:
  trattala sempre come pacchetto core (prova reale dell'app, non solo build).

## Report finale

| PR | Dipendenza | Ecosistema | Rebase | Build | Lint/Test | CI | Merge | Branch |
|----|-----------|-----------|--------|-------|-----------|----|----|--------|

più, in chiaro, **cosa resta da gestire a mano**: PR saltate e perché, major in attesa di
conferma, branch locali lasciati per ispezione, security update non ancora chiusi.
