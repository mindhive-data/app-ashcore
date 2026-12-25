# Developing ashcore locally

ashcore turns Malaysian bank statements into management accounts. It is a React app
that runs entirely in the browser: there is no backend, database, login or `.env`.

## Set up

Needs Node 20.19+ or 22.12+.

```bash
git clone https://github.com/mindhive-data/app-ashcore.git
```

```bash
cd app-ashcore
```

```bash
npm ci
```

```bash
npm run dev
```

Open http://localhost:5173. Edits to `src/` reload the page.

**Try it:** click **Sample**, open the **Opening** tab, click **Generate FS**, then go
through JE to Dashboard. Data lives in memory, so a full page refresh clears it: use
**Save** to download a session file and **Load** to restore it.

## Build

`docs/` is the committed production build for app.ashcore.my.

| Command | Writes to | Use for |
| --- | --- | --- |
| `npx vite build --outDir dist` | `dist/` (git-ignored) | Checking a build locally |
| `npm run build` | `docs/` (replaced each time) | A release: commit `docs/` with the source |

Changing `src/` alone does not change the site. `docs/` must be rebuilt and committed.
`public/CNAME` holds the domain and is copied into every build, so keep it.

## Where things are

Nearly everything is in `src/App.jsx` (about 15,900 lines). Search for these names:

| Search for | What it does |
| --- | --- |
| `COMPANY_TYPES` | Entity types and tax rates |
| `CHART_OF_ACCOUNTS` | GL codes |
| `FS_STRUCTURE` | Statement lines and the keywords that classify transactions |
| `const FSEngine` | The accounting engine, below |
| `const parseCSVText` | Reads bank statements |
| `const sampleTxs`, `const loadSample` | Sample company |
| `export default function App` | All state, handlers and screens |
| `const run = ` | What **Generate FS** does |
| `const saveSession`, `const loadSession` | Session file; add new saved fields to both |
| `tab === 'upload'` (or another tab id) | The screen for that tab |

## How the numbers flow

1. `parseCSVText`: statement to transactions. Money in is positive, money out negative.
2. `FSEngine.classify`: first matching keyword wins, so rule order matters. No match goes to `SUSPENSE`.
3. `FSEngine.createJE`: each transaction becomes a debit and credit.
4. `FSEngine.buildTB`: opening balances plus entries. Debits are positive, credits negative.
5. `FSEngine.genFS`: P&L, balance sheet and cash flow. Subledger figures can override the trial balance here.

## Checks

`npm test` checks that the Full FS report (`src/fsReport.js`, used by the PDF, HTML, Word and Excel
exports) adds up. The rest of the app has no automated tests. `npm run lint` reports many existing unused-variable errors.
Treat any `no-undef` error as a real crash. After changing calculations, generate the sample
and check the totals on the TB, BS and CF tabs.
