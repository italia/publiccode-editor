---
name: merge-dependabot-dev-deps-pr
description: Lavora le PR aperte di Dependabot una per volta - rebase, checkout locale, npm i, build, attesa CI, squash merge e cancellazione dei branch locale e remoto. Accetta come argomento il filtro sul titolo (default "build(deps-dev):"). Usala quando l'utente chiede di processare, verificare o mergiare le PR di Dependabot o i bump di dipendenze.
---

# Merge delle PR di Dependabot

Procedura per smaltire le PR aperte di Dependabot su questo repo in sicurezza: ogni PR
viene rebasata, costruita **in locale** e mergiata solo se build e CI sono verdi.

**Copre solo `build(deps-dev):`**, cioè le dipendenze di sviluppo. Per le
`build(deps):` — dipendenze di produzione, GitHub Actions e moduli Go del validatore
WASM — usa la skill gemella `merge-dependabot-deps-pr`, che instrada le verifiche per
ecosistema e non auto-mergia i major. Non usare questa skill al posto di quella: qui la
sola build verde basta perché una dev dependency rotta fallisce subito e rumorosamente,
cosa che per una dipendenza di produzione non è vera.

## Perché una per volta

Quasi tutte le PR di Dependabot per npm toccano `package-lock.json`. Appena ne mergi una,
il lockfile di tutte le altre diventa obsoleto e il loro verde di CI si riferisce a uno
stato di `main` che non esiste più. Quindi: **una PR per volta**, rebase prima di ogni
verifica, e si riparte sempre da un `main` aggiornato. Mai lanciare il ciclo in parallelo
su più PR.

## Argomento

Il filtro sul prefisso del titolo. Default: `build(deps-dev):`.

- `/merge-dependabot-dev-deps-pr` → solo le `build(deps-dev):`
- `/merge-dependabot-dev-deps-pr build(deps-dev): bump @types` → un sottoinsieme più stretto

Per le `build(deps):` **non** passare il filtro qui: usa `merge-dependabot-deps-pr`, che
applica le verifiche giuste per quell'ecosistema.

Selezione delle PR in scope, in ordine di numero crescente:

```sh
gh pr list --state open --limit 100 \
  --json number,title,headRefName,author,isDraft,mergeable,mergeStateStatus \
  --jq 'sort_by(.number)[]
        | select(.author.login == "app/dependabot")
        | select(.isDraft | not)
        | select(.title | startswith("<FILTRO>"))'
```

Escludi sempre i draft e le PR non di Dependabot. Mostra all'utente l'elenco selezionato
prima di partire.

## Vincoli di questo repo (già verificati, non riscoprirli)

- `npm run build` esegue `prebuild` → `build:wasm` (serve **Go** sul PATH) +
  `build:licenses` (serve rete verso `spdx.org`). Se Go manca o `spdx.org` è
  irraggiungibile la build fallisce **per motivi d'ambiente**, non per colpa della PR: è
  esattamente ciò che la build di baseline serve a distinguere.
- Gli output di build sono gitignored (`public/main.wasm`, `public/wasm_exec.js`,
  `src/generated/`, `dist/`): non sporcano il working tree.
- Nessun `.env` necessario: le var in `src/app/contents/constants.ts` hanno default.
- Merge in **squash**: mantiene lo storico lineare `… (#NNN)` e i Conventional Commits,
  che sono load-bearing per release-please (vedi AGENTS.md).
- Il repo ha `delete_branch_on_merge: true`: il branch remoto sparisce da solo al merge.
  Verificalo comunque, non darlo per scontato.
- **CodeQL riporta conclusione `NEUTRAL` (bucket `skipping`): non è un fallimento.**

## Pre-flight (una volta sola, prima della prima PR)

```sh
go version && node -v && npm -v && gh auth status
git checkout main && git pull --ff-only origin main
npm i && rm -rf dist && npm run build     # build di baseline
```

Se la build di baseline fallisce, **fermati e segnalalo**: l'ambiente è rotto e ogni
fallimento successivo sarebbe indistinguibile da un problema della PR. Non toccare nessuna
PR.

## Ciclo per ogni PR

### 1. Rebase

```sh
BEFORE=$(git ls-remote --heads origin <branch> | cut -f1)
gh pr comment <N> --body "@dependabot rebase"
```

Poi attendi con un loop **in background** (`Bash` con `run_in_background: true`, poll 20s,
timeout 15 min) che esca appena si verifica una di queste condizioni, stampando quale:

- lo SHA del branch remoto è diverso da `$BEFORE` → rebase eseguito;
- è comparso un nuovo commento di `dependabot` dopo il tuo (es. *"already up-to-date"*,
  oppure un errore di conflitto) → leggilo e decidi;
- la PR non è più `OPEN` → Dependabot l'ha chiusa (a volte chiude e ricrea):
  **notifica e passa alla PR successiva**, non mergiare nulla.

Niente `sleep` in foreground: è bloccato dall'harness.

**Due trappole già incontrate, non ricascarci:**

1. `gh pr view --json headRefOid` è **cachato e resta indietro** anche di minuti dopo il
   force-push di Dependabot. Per rilevare il rebase usa il ref remoto, che è autoritativo
   e immediato:
   ```sh
   git ls-remote --heads origin <branch> | cut -f1
   ```
2. `git ls-remote` può fallire in modo transitorio e restituire **output vuoto**: vuoto
   **non** significa "branch cancellato". Controlla il codice d'uscita, ignora gli errori,
   e concludi che il branch è sparito solo dopo ≥3 letture vuote consecutive *confermate*
   da `gh pr view <N> --json state` diverso da `OPEN`. Senza questa guardia il loop esce
   con un falso "PR chiusa" e ti fa saltare una PR buona.

Se dopo 15 minuti non succede niente, o se Dependabot segnala un conflitto non
risolvibile: **notifica, non mergiare, passa oltre.**

### 2. Checkout locale

```sh
git fetch --force origin <branch>
git checkout -B <branch> FETCH_HEAD
git rev-parse HEAD        # deve coincidere con l'headRefOid corrente della PR
```

Il `--force` è obbligatorio: il rebase di Dependabot è un force-push, senza `--force` il
fetch del ref remoto viene rifiutato o resta indietro.

### 3. Build

```sh
npm i
rm -rf dist
npm run build
```

Poi `git status --porcelain`: se `npm i` ha modificato `package-lock.json` (segnale che il
lockfile di Dependabot non è quello che npm rigenererebbe) **segnalalo nel report** e
ripristinalo con `git restore package-lock.json`, così il working tree resta pulito.

### 4a. Build OK → attendi la CI, poi mergia

Attendi in background (poll 30s, timeout 20 min) che i check del **nuovo** SHA siano
completi:

```sh
gh pr checks <N> --json name,bucket,state
```

Verde = nessun check in bucket `fail` o `cancel` e nessuno `pending` (`skipping` è ok:
è il bucket di CodeQL). Se un check fallisce → **non mergiare**, notifica, passa oltre.

```sh
gh pr merge <N> --squash --delete-branch
```

### 4b. Build KO → stop su quella PR

**Non mergiare.** Notifica l'utente con: numero PR, dipendenza, comando fallito e
l'estratto rilevante dell'output. Va gestita a mano.

Torna su `main` (`git checkout main`) ma **lascia in piedi il branch locale** così
l'utente può ispezionarlo — dillo esplicitamente nel report — e passa alla PR successiva.

### 5. Pulizia

```sh
git checkout main && git pull --ff-only origin main
git branch -D <branch>
git ls-remote --heads origin <branch>     # deve essere vuoto
# solo se il branch remoto è ancora lì:
git push origin --delete <branch>
git fetch --prune origin
```

Poi riparti dal punto 1 con la PR successiva, da `main` aggiornato: così il rebase della
PR seguente è reale e non un no-op.

## Regole di stop (non negoziabili)

- **Mai** mergiare una PR la cui build locale è fallita o i cui check CI non sono verdi.
- **Mai** committare o pushare direttamente su `main`.
- **Mai** usare `--force` verso `origin`.
- **Mai** riprovare a forzare un merge che GitHub ha rifiutato: notifica e basta.
- **Mai** risolvere a mano i conflitti di una PR di Dependabot: è compito suo, richiedi un
  rebase o segnala.
- Non toccare le PR fuori dal filtro richiesto, né i draft, né le PR umane.

## Report finale

Chiudi sempre con una tabella, una riga per PR:

| PR | Dipendenza | Rebase | Build | CI | Merge | Branch |
|----|-----------|--------|-------|----|----|--------|

più, in chiaro, l'elenco di **cosa resta da gestire a mano** (PR saltate e perché, branch
locali lasciati in piedi per ispezione, lockfile che `npm i` ha riscritto).

Verifiche di chiusura:

```sh
git log --oneline -8                              # un commit squash per PR mergiata
gh pr list --state open --json number,title       # nessuna PR residua nel filtro
git branch --list 'dependabot/*'
git ls-remote --heads origin 'dependabot/*'
```
