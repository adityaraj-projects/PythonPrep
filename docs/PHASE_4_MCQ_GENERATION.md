# Phase 4: Source-based MCQ generation

## Requirements and deployment

The `generate-mcqs` Supabase Edge Function requires an authenticated admin and
readable extracted text from one or more materials in the selected week. It
generates candidates only; it does not publish or insert questions. The admin
UI validates the response and inserts questions as unpublished drafts with
their source material and source page.

Deploy after applying the database migration:

```powershell
supabase functions deploy generate-mcqs
supabase secrets set AI_PROVIDER_API_KEY=<provider-secret> AI_MODEL=<model-name> AI_PROVIDER_URL=<openai-compatible-chat-completions-url> APP_ORIGIN=<deployed-app-origin>
```

`AI_PROVIDER_API_KEY` is a server-side Edge Function secret and must never be
placed in a `VITE_` variable or browser code. `AI_MODEL` and
`AI_PROVIDER_URL` configure the OpenAI Chat Completions-compatible provider.
The default provider URL is OpenAI's chat-completions endpoint. Set `APP_ORIGIN`
to the exact application origin in production. If omitted, CORS permits any
origin; authentication and database admin authorization still apply, but
restricting the origin is recommended.

Supabase injects `SUPABASE_URL` and `SUPABASE_ANON_KEY` into the Edge Function
environment. The function forwards the caller's bearer token to Supabase,
verifies the user session, and checks `public.is_admin()` before reading
materials or calling the model.

## Input and output safeguards

- The request accepts 1–10 selected materials and 1–30 questions.
- Requested easy/medium/hard counts must be non-negative integers that sum to
  the requested total; the result must match that exact distribution.
- Selected topic must belong to the selected week, and source materials must
  belong to that week and be compatible with the topic.
- Only `ready` extracted pages are sent to the provider, with an 80,000
  character upper bound.
- Every returned question must contain four distinct non-empty options, a
  valid answer and difficulty, a source material selected for the request, and
  a cited page available in that material. Duplicate question stems are
  rejected.
- Any provider or validation failure returns an error and saves no questions.
- Generated questions remain drafts until a separate admin review and publish
  action.

Treat source documents as untrusted input. The system prompt explicitly tells
the model to ignore instructions embedded in the materials and to use only
source-supported facts. This is a quality safeguard, not a guarantee of
factual correctness; admins must verify every answer and explanation before
publishing.

The Edge Function has not been deployed or tested against a live provider in
this environment. Configure secrets only in the Supabase project and complete
the steps in [SUPABASE_LIVE_VERIFICATION.md](./SUPABASE_LIVE_VERIFICATION.md).
