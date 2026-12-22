# IO Bid

IO Bid finds Colombian public tenders in SECOP II, shows each company the ones that suit it, and checks whether the company meets what they ask for. The aim is to automate most of the work between finding a tender and presenting an offer.

> **Status:** in development, not deployed. The back end works; the screens are being built. See [What is missing](#what-is-missing).

## What it does today

- **Finds tenders.** Imports the open processes of SECOP II from datos.gov.co and scores them against each company's settings.
- **Reads documents.** Extracts the text of PDF, Word, Excel and ZIP files page by page, and points to the pages that state requirements.
- **Fills in the company profile** from its RUP (financial figures and past contracts), for a person to confirm.
- **Checks requirements.** Compares financial limits and experience with the profile, for one company or a consortium. Every requirement can quote its page, and the quote is verified.
- **Shows the market.** Money awarded, open and planned, by entity, department, type of contract and year.
- **Alerts by email.** Each person chooses which tenders they want to hear about.
- **Separates companies.** Each one has its own people, settings, documents and decisions.

## How it is built

| Part | Technology |
|---|---|
| Web client, `frontend/` | Angular 22, TypeScript |
| API and import jobs, `backend/` | Python 3.13, FastAPI, SQLAlchemy |
| Database | SQLite in development, PostgreSQL in production |

```
datos.gov.co ──> import jobs ──> database <──> API <──> web client
                                                ^
                        uploaded files ─────────┘
```

In `backend/src/bid_tracker/`:

- `domain/`: the rules (matching, compliance, values that look wrong). No database or network.
- `secop/`: reads the public datasets and turns them into the domain's models.
- `documents/`: reads files, finds the pages that matter and understands the RUP.
- `store.py`, `accounts.py`, `market.py`: the database. Everything private goes through `Workspace`, which belongs to one company.
- `api/`: the HTTP API.
- `texts.py`: every text the server writes for people.

In `frontend/src/`, `tokens.css` holds every colour, size and movement, and the texts of the screens live in JSON files.

The arithmetic of compliance is always done by code. An AI, when it is added, will only point out what the documents ask for.

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node.js.

```bash
cd backend
uv sync
uv run python -m bid_tracker.import_bids                          # open tenders
uv run python -m bid_tracker.import_market                        # market totals, several minutes
uv run python -m bid_tracker.manage invite "My company" me@example.com   # prints an invitation link
uv run uvicorn --factory bid_tracker.api.app:create_app --port 8000
```

```bash
cd frontend
npm install
npm start
```

Open the invitation link on http://localhost:4200 and choose a password.

## Settings

All are environment variables, and all are optional in development.

| Variable | Use |
|---|---|
| `DATABASE_URL` | For example `postgresql+psycopg://user:password@host/name`. Without it, `backend/io-bid.db` is used |
| `APP_URL` | Address of the web client, used in invitations and alerts |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `ALERT_SENDER` | Email alerts. They are off while `SMTP_HOST` is missing |

Never commit keys, company papers or tender files. `test_data/` is ignored by git and is the place for real files used in tests on your computer.

## Test it

```bash
cd backend
uv run pytest && uv run ruff check . && uv run mypy src
```

```bash
cd frontend
npm test -- --watch=false && npm run build
```

## What is missing

- The remaining screens of the approved design.
- A test on PostgreSQL, and database migrations.
- Reading requirements with AI, with a key for each company. Today people enter them.
- Text recognition for scanned documents, and keeping the original files.
- Residual capacity (*capacidad residual*).
- Schedules for the imports, deployment, monitoring and backups.

Known limits:

- The public dataset of tenders is reloaded once a day, so a new tender can take a day or more to appear.
- SECOP does not allow automatic downloads of its documents. People download them there and upload them here.

## The previous version

`src/`, `supabase/` and the configuration files in the root belong to the first version, made with Next.js and Supabase. The new app does not use them, and they will be removed.
