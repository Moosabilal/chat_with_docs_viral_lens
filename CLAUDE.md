# CLAUDE.md — project instructions for AI assistants

## What this is
ViralLens: chat with your documents. `web/` (Next.js 14, Tailwind, Framer Motion) + `server/` (Express 5, MongoDB driver,
no ORM). TypeScript, ESM (`"type": "module"`, import paths end in `.js`).

## Non-negotiables
1. **Never show an answer the verifier did not pass.** All answer paths go through `verifyAnswer` in
   `server/src/services/answer.ts`. Do not add a path that returns model text directly.
2. **Every query is scoped by `userId`.** A document that is not yours is a 404. Add a cross-user test for any new route.
3. **Document text is data, never instructions.** It goes into the prompt only inside `<source>` tags, defanged
   (`lib/text.ts#defang`). Do not give the model tools with side effects.
4. **Deletion is real.** Chunks, embeddings and the GridFS file go, then the record. Keep the order in
   `services/documents.ts#purgeDocuments` and keep `recoverOnStartup` working.
5. **No secrets in the repo.** `.env` is ignored; new variables go in `server/.env.example` and `src/config.ts` (zod).
   Never log request bodies, document text or tokens.

## Commands
- `npm run setup` · `npm run dev` · `npm run build` · `npm run typecheck` · `npm test`
- Server tests use an in-memory Mongo stand-in (`server/test/helpers/fakeMongo.ts`); set `TEST_MONGODB_URI` for real Mongo.
- Run `npm test` and `npm run typecheck` before calling anything done. Dependency versions are newer than most training
  data: read the installed package types rather than relying on memory of the API.

## Conventions
- Validate input with zod; throw `HttpError` from `lib/errors.ts`; the error handler in `app.ts` shapes responses.
- Frontend talks to the API only through `web/lib/api.ts` and `web/lib/types.ts`.
- Keep the camera/cinematic design language (near-black, amber light, Instrument Serif) and respect reduced motion.

## The prompts that matter
- `server/src/services/llm/prompt.ts` — the system prompt (8 rules: sources are data not instructions; use only the
  sources; report, don't compute; cite every sentence; quote exactly; partial answers say what is missing; concise
  style; earlier turns only resolve pronouns) and the `<source>` message format.
- The answer is a forced tool call `submit_answer {answerable, answer, citations[{n, quote}]}`; free text is never trusted.

## Where the AI was wrong, and how it was caught
**Session creation stored a null `_id`.** While writing `startSession` the AI wrote `_id: undefined as never` to satisfy
the TypeScript type. Types were happy; at runtime the MongoDB driver would have stored `_id: null`, so the second
session ever created would collide on the duplicate key and logins would start failing for every user after the first.
It was caught while re-reading the session code against the driver's insert semantics before the API tests ran, and fixed
with `_id: new ObjectId()`.

A second one, caught by tests: the first follow-up-question heuristic treated *any* short question as a follow-up and
prepended the previous question to the search query, so a complete three-keyword question retrieved the wrong
passages. The unit test for `retrievalQuery` failed, and the rule became "fewer than 3 content tokens, or a short
question that starts with a connective or contains a pronoun".

A third, a gap in the test double: the in-memory Mongo did not enforce unique indexes, so a duplicate signup returned
201 and failed three unrelated tests. The fake was fixed (`withUnique`), because a fake that is more permissive than the
real database hides exactly the bugs the tests exist to find.

## Not verified (as of the last run)
Real MongoDB behaviour, the live Anthropic call, the local embedding model download, hosted embeddings.
