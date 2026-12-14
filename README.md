# ViralLens — chat with your documents

Upload PDFs, Word files or text files, then ask questions. Every answer carries citations that open the exact
passage or table row it came from, and **an answer is only shown if its quotes check out against your files**.
If nothing supports an answer, you are told that instead of getting a guess.

TypeScript throughout: **Next.js 14 + Tailwind** (`web/`) and **Express 5** (`server/`). MongoDB stores everything,
including the uploaded files (GridFS). Claude writes the answers. No "chat with your docs" template or RAG framework
is used: ingestion, chunking, retrieval and verification are written here.

## Run it

You need Node 20+ and a MongoDB (Atlas free tier is fine).

```bash
cp server/.env.example server/.env     # then paste MONGODB_URI and GEMINI_API_KEY (or ANTHROPIC_API_KEY) into server/.env
npm run setup                          # installs root, server and web
npm run dev                            # API on :4000, app on :3000
```

Open http://localhost:3000, sign up, drop in a document.

- The first run with `EMBEDDINGS_PROVIDER=local` downloads a ~25 MB embedding model (Xenova/all-MiniLM-L6-v2) from
  huggingface.co. Nothing you upload is sent to a third party for embedding. To use a hosted embedding API instead, set
  `EMBEDDINGS_PROVIDER=openai` plus `OPENAI_API_KEY` (any OpenAI-compatible endpoint) and lower `MIN_COSINE` (see risks).
- `server/.env` is gitignored. Only `server/.env.example` is committed. Secrets never go in the repo.
- Production: `npm run build && npm start`. Set `COOKIE_SECURE=true`, `TRUST_PROXY=1` behind a proxy and
  `FRONTEND_ORIGIN` to the public URL. The browser only ever talks to Next; `/api/*` is proxied to Express
  (`BACKEND_URL`, default `http://localhost:4000`), so the session cookie is first-party and SameSite=Lax works.
- Tests: `npm test` (see [Testing](#testing)).

## How it works

```
upload ─▶ sniff type ─▶ extract (pages, text, tables) ─▶ chunk ─▶ embed ─▶ MongoDB
                                                                                │
question ─▶ hybrid retrieve (BM25 + vectors, RRF) ─▶ relevance gate ─▶ Claude (forced JSON tool call)
                                                                                │
                                   verify every quote, number and citation ◀────┘
                                                  │ pass                         │ fail (1 retry, then "couldn't verify")
                                                  ▼
                                   answer + citations (page, passage, table row)
```

**Ingestion.** File type is decided by magic bytes, not by extension or MIME type. PDFs are read with pdf.js text
positions, grouped into lines and cells; runs of multi-cell lines become tables with a detected header, a caption if
there is one, and repeated page headers/footers removed. DOCX goes through mammoth; TXT/MD through a pipe-table parser.
Chunks never cross a page, so the page number in a citation is true. Table chunks repeat the header and render each row
as `Column: value | Column: value`, so a row is understandable on its own. Scanned or empty PDFs are rejected with a
clear message rather than silently producing nothing (no OCR).

**Retrieval.** BM25 and cosine similarity over the user's `ready` chunks only, merged with reciprocal-rank fusion.
A relevance gate runs before the model: if no chunk is similar enough or covers enough of the question's keywords, the
model is **not called** and the answer is "No supporting passage found".

**Answering.** Claude must call a `submit_answer` tool returning `{answerable, answer, citations:[{n, quote}]}`.
The server then verifies it (below). The reveal animation in the UI is cosmetic, because the answer has already passed
verification when it arrives.

### How each concern from the brief is handled

| Concern | What the code does |
| --- | --- |
| A wrong answer is worse than none; show where it came from | `verifyAnswer` (server/src/services/answer.ts): every quote must appear **verbatim** in the cited source; every sentence of 4+ words needs a `[n]`; every number in the answer must occur in the cited sources (so no arithmetic or invention). One retry with the problems fed back, then "couldn't verify". Citations return page, surrounding text and, for tables, the windowed table with the row highlighted. |
| Private documents | Every query is scoped by `userId` at the data layer; other users' ids return 404, not 403. Retrieval loads only the asker's chunks, so another user's text can never reach the prompt. Auth is scrypt-hashed passwords + random server-side sessions (hashed at rest, revocable), httpOnly SameSite cookie, Origin check on writes, rate limits, helmet. Chat history is not stored, so nothing derived from a document outlives it. |
| Newer versions | Same filename (case-insensitive) or an explicit "new version" upload creates v(N+1). The old version is marked superseded and **its chunks are deleted**, so it cannot be retrieved. It stays listed as "retired" until deleted. A byte-identical re-upload is detected by SHA-256 and changes nothing. |
| Long PDFs with tables | Table detection described above; table citations show the real table. Wrapped cells and multi-column layouts are weak spots (see not built). |
| Documents written by other people | Document text is passed to the model only inside `<source>` tags as data, with tag look-alikes defanged, via a forced tool with no side effects. A heuristic scan flags instruction-like text (shown to the user in the library), and `verifyAnswer` rejects any citation whose quote *is* an injection pattern. The scan is only a signal; the structure is the defence. |
| "When I delete something, it's gone" | Delete sets status `deleting`, removes the chunks (text + embeddings), then the GridFS file, then the record. A crash mid-way is finished on next start (`recoverOnStartup`). Deleting the current version deletes all versions. Account deletion wipes everything for the user. No trash. |

## Decisions and trade-offs

- **Verify before show, no token streaming.** I chose to hold the answer until it is verified. Cost: a second or two of
  latency and no live tokens. Benefit: nothing unverified is ever on screen. This is the decision I would defend hardest.
- **Strict number check.** An answer containing a number that is not in the cited text is rejected, even if the
  arithmetic is right. This blocks invented figures but also blocks "the total is 120" when the sources say 70 and 50.
  The user gets "couldn't verify" and the sources. I prefer that failure to a confident wrong total.
- **Hybrid retrieval, in process.** Chunks are loaded per user and scored in Node. No vector database to run, and it is
  fast for hundreds of documents. It will not scale to millions of chunks (Atlas Vector Search is the next step).
- **Local embeddings by default.** Private documents are not sent to an embedding vendor. Trade-off: a small model and a
  one-time model download. Embeddings record their model name and are only compared with the same model.
- **MongoDB for everything**, including files (GridFS), so one deletion path covers all data and there is one thing to run.
- **Server-side sessions over JWTs**, so logout and account deletion actually revoke access.
- **In-process job queue** (concurrency 2, 3 processing docs per user). Simple; jobs do not survive a restart, but stuck
  documents are marked failed on boot and can be re-uploaded.
- **Heuristic injection scan** is deliberately a notice, not a filter. A filter would be bypassable and would hide
  information from the person who owns the document.

## What I did not build (and why)

- **OCR** for scanned PDFs: they are rejected with a message. Time, and OCR errors would feed wrong numbers into answers.
- **Hidden-text injection detection** (white-on-white, tiny fonts) and image-borne instructions.
- **Wrapped table cells, merged cells, multi-column page layouts**: extraction can mis-assign cells. The source panel
  and "Open original" exist so a user can check.
- **Persistent chat history**, email verification, password reset, SSO, sharing between users.
- **Scale work**: Atlas Vector Search, a durable job queue, per-user storage quotas beyond a document count.
- **Streaming** of verified answers.

## Biggest risks

1. **Prompt injection is mitigated, not solved.** A model could still be steered into a *different true quote* from
   the same document. Verification ensures the quote is real, not that it is the best one.
2. **Extraction mistakes become confident answers.** A misread table cell is still "verbatim" from the extracted text.
   Mitigation: the source panel shows the extracted text and links the original file.
3. **The number rule can reject correct answers** (see trade-offs) and cannot catch a wrong number that happens to occur elsewhere in the cited passage.
4. **`MIN_COSINE` (0.30) is tuned for MiniLM.** Other embedding models have different score ranges; adjust it when switching.
5. **Per-query chunk loading** is O(chunks per user). Fine now, a bottleneck later.
6. **Same-site assumption.** The cookie is SameSite=Lax and first-party only because of the Next proxy. Hosting web and
   API on unrelated domains needs a different cookie/CSRF design.

## Testing

`npm test` runs 56 tests (36 unit, 20 API) with `tsx --test`: extraction (tables, captions, header/footer stripping,
scans, page limits), chunking, quote matching, answer verification, retrieval scoring, and the HTTP API, including
two-user isolation, version retirement, injection handling, deletion and crash recovery.

By default the suite runs against an **in-memory stand-in for the MongoDB driver** so it needs no database. Set
`TEST_MONGODB_URI` to run the same suite against a real MongoDB (it uses a throwaway database and drops it).

**Verified in development:** unit and API suites, type-checks, production builds, and a browser run of the whole journey
(sign up, upload, ask, open citation, not-found answer, delete, log out) against the in-memory database.
**Not verified:** a real MongoDB (GridFS, TTL and unique indexes are exercised only by the stand-in unless you set
`TEST_MONGODB_URI`), the live Anthropic API (tests use a scripted model), the local embedding model download, and
OpenAI-compatible embeddings.

## Layout

```
server/  Express API: routes/, services/{ingest,embeddings,llm,retrieval,answer,documents}, middleware/, test/
web/     Next.js app: app/ (landing, auth, workspace), components/, lib/api.ts (typed client)
CLAUDE.md  AI setup notes and the place the AI was wrong
```
