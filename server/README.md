# ViralLens — server

Express 5 + MongoDB. See the [root README](../README.md) for the design.

```bash
cp .env.example .env     # paste MONGODB_URI and GEMINI_API_KEY (or ANTHROPIC_API_KEY)
npm install
npm run dev              # http://localhost:4000
```

Missing or invalid env vars stop the server at boot with a readable message. An unreachable MongoDB does too.

## API (all under `/api`, JSON, cookie `vl_session`)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/signup` · `/auth/login` | `{name?, email, password}`. Password 8+ chars. Rate limited. |
| POST | `/auth/logout` · GET `/auth/me` | |
| DELETE | `/auth/account` | Requires `{password}`. Erases every document, chunk, file and session. |
| GET | `/documents` | Current and retired versions with ingest `status` / `stage`. |
| POST | `/documents` | multipart `file` (+ optional `replaces` doc id). 202 while processing; 200 `duplicate:true` for an identical file. |
| GET | `/documents/:id` · `/documents/:id/file` | Metadata · original file download. |
| DELETE | `/documents/:id` | Permanent. Returns `{deletedIds}` (all versions when deleting the current one). |
| POST | `/chat` | `{question, history?}` → `{kind:"grounded", text, citations[]}` or `{kind:"no-answer", reason, text, closest?}`. |

State-changing requests must carry an `Origin` matching `FRONTEND_ORIGIN`.

## Tests

```bash
npm test                              # in-memory MongoDB stand-in, scripted model
TEST_MONGODB_URI=mongodb://… npm test # same suite against a real MongoDB (throwaway database)
npm run typecheck
```

Fixtures in `test/fixtures` (a 4-page PDF with a table and an injection line, a scanned-style blank PDF, two versions of a DOCX).
