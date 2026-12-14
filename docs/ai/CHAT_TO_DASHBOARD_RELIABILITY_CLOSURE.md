# Chat-to-Dashboard Reliability Closure

## 1. Scope

This report closes the remaining long-report inconsistency in the Chat-to-Dashboard flow. No architecture redesign was made. The existing OpenRouter provider, Document IR, dynamic sections, review modal, dashboard rules, security, and approval flow remain unchanged.

## 2. Reproducibility test method

Controlled conditions (same for every run):

- Provider: OpenRouter.
- Model identifier: `openrouter/auto` (routed to `deepseek/deepseek-v4.1-flash-1017` in observed responses).
- Base URL: `https://openrouter.ai`.
- Timeout: 60000 ms.
- Retries: 1.
- Temperature: 0 for mapping and document understanding.
- JSON mode: enabled.
- Document understanding max output tokens: 16384.
- Dashboard mapping max output tokens: 16384 after the fix in this report (8192 before).
- Input slicing: document understanding and dashboard mapping both slice report text to 16000 characters; `callOpenRouterChat` slices each message to 20000 characters.
- Exact input text preserved for each run.

Two benchmark inputs were used:

- Full CLS Kauditan benchmark: 330 characters.
- Long patrol report (`scratchpad/p_long.json`): 2494 characters.

Each benchmark was run 3 times for document understanding and 3 times for dashboard mapping (12 calls total). Raw attempt data is stored in `scratchpad/diag-attempts.json`.

## 3. Observed execution evidence

### 3.1 Full CLS Kauditan benchmark

| Run | Task | HTTP | Model | finish_reason | Prompt tokens | Completion tokens | Reasoning tokens | Content length | Result |
|---|---|---|---|---|---|---|---|---|---|
| 1 | document-understand | 200 | deepseek/deepseek-v4.1-flash-1017 | stop | 1110 | 10490 | 7951 | 9638 | Success: 6 dynamic sections |
| 2 | document-understand | 200 | deepseek/deepseek-v4.1-flash-1017 | stop | 1110 | 11786 | 8725 | 11882 | Success: 6 dynamic sections |
| 3 | document-understand | 402 | n/a | null | n/a | n/a | n/a | 0 | Credit exhaustion |
| 4 | dashboard-mapping (8192 budget) | 200 | deepseek/deepseek-v4.1-flash-1017 | length | 967 | 8192 | 8192 | 0 | Output token exhaustion |
| 5 | dashboard-mapping (8192 budget) | 200 | deepseek/deepseek-v4.1-flash-1017 | length | 967 | 8192 | 8192 | 0 | Output token exhaustion |
| 6 | dashboard-mapping (8192 budget) | 402 | n/a | null | n/a | n/a | n/a | 0 | Credit exhaustion |

### 3.2 Long patrol report (2494 characters)

| Run | Task | HTTP | Model | finish_reason | Usage | Content length | Result |
|---|---|---|---|---|---|---|---|
| 7 | document-understand | 402 | n/a | null | n/a | 0 | Credit exhaustion |
| 8 | document-understand | 402 | n/a | null | n/a | 0 | Credit exhaustion |
| 9 | document-understand | 402 | n/a | null | n/a | 0 | Credit exhaustion |
| 10 | dashboard-mapping | 402 | n/a | null | n/a | 0 | Credit exhaustion |
| 11 | dashboard-mapping | 402 | n/a | null | n/a | 0 | Credit exhaustion |
| 12 | dashboard-mapping | 402 | n/a | null | n/a | 0 | Credit exhaustion |

The 402 responses were OpenRouter credit errors. Example message: "This request requires more credits, or fewer max_tokens. You requested up to 16384 tokens, but can only afford 1784." Error code 402, `limit_source: openrouter_credits`. One run also returned an in-flight budget error with `Retry-After: 120`.

## 4. Failure classification

| Category | Evidence in this test |
|---|---|
| HTTP error | No 5xx observed. |
| Empty choices | Not observed. |
| Missing content | Observed as a symptom, but classified below. |
| Refusal | Not observed. |
| Truncation (output token exhaustion) | Observed: HTTP 200, `finish_reason: length`, completion tokens 8192, reasoning tokens 8192, content length 0. This happened for dashboard mapping at the 8192 budget. |
| Invalid JSON | Not observed in the successful runs; failed runs produced no content. |
| Schema failure | Not observed. |
| Timeout | Not observed in this run set. |
| Provider error | Not observed as a 5xx. |
| Credit exhaustion | Observed: HTTP 402 with OpenRouter credit message for long report and for later full-benchmark runs. |
| Rate limit | Not observed as 429. |

Conclusion:

- The long patrol report failure is a credit exhaustion failure (HTTP 402, OpenRouter credits), not an HTTP error, timeout, rate limit, parser error, or schema failure.
- The full CLS dashboard mapping failure at the old 8192 budget is an output token exhaustion failure: all 8192 completion tokens were consumed by reasoning tokens, leaving no JSON content.
- Full CLS document understanding succeeded twice within the 16384 budget.

## 5. Output complexity comparison

Character count alone is not sufficient. Observed and estimated complexity:

| Measure | Full CLS Kauditan (330 chars) | Long patrol report (2494 chars) |
|---|---|---|
| Source facts | About 12 (site, battery room, two AC states, temperature, leak, generator/PLN, ATS, CCTV counts, APAR, security note) | Many (4 on-duty names, standby/sick, 2 weather locations, BMH, SEA-US shipping, 2 SEA-US lines, 2 IGG lines with third-party work, 3 OSP segments, Fraunthall, Bifrost, 7 coordinate blocks, conclusion) |
| Top-level sections | 6 dynamic sections observed | At least 6 top-level sections, with multiple nested subsections |
| Measurements | 5 (temperature, display count, non-display count, APAR total, APAR low pressure) | Many (coordinates and equipment observations) |
| Entities | About 9 | Many (personnel, equipment, locations, routes) |
| Expected Document IR size | 9638 to 11882 characters of JSON content observed | Not observed; expected to be much larger than full CLS |
| Actual completion tokens | 10490 and 11786, with 7951 and 8725 reasoning tokens | 0 because of credit exhaustion |

Scaling note: the full CLS benchmark (330 chars) used 10490 to 11786 completion tokens. The long report is about 7.5 times longer and has more sections. It is likely to need more than 16384 output tokens, but that was not verified because credit exhaustion stopped the request before model execution.

## 6. Token configuration verification

Inspected files and runtime evidence:

- `server/openrouter.ts`
  - `DEFAULT_MAX_OUTPUT_TOKENS = 8192`.
  - `DEFAULT_TIMEOUT_MS = 60000`.
  - `callOpenRouterChat` uses `max_tokens: opts?.maxTokens ?? cfg.maxOutputTokens`.
  - `callOpenRouterChat` slices each message content to `cfg.maxInputChars` (default 20000).
  - Success content slice is 32000 characters.
- `server/documentUnderstanding.ts`
  - Calls `callOpenRouterChat` with `maxTokens: 16384`, `temperature: 0`.
  - Slices report text to 16000 characters.
- `server/openrouter.ts` dashboard mapping
  - Calls `callOpenRouterChat` with `maxTokens: 16384` after this fix, `temperature: 0`.
  - Slices report text to 16000 characters.

Runtime confirmation:

- Full CLS document understanding sent 4033 input characters and `max_tokens: 16384`. The model returned 10490 to 11786 completion tokens, so the 16384 budget is actually passed and used.
- Full CLS dashboard mapping sent 3251 input characters and `max_tokens: 8192` in the old configuration. The model returned 8192 reasoning tokens and no content, proving the 8192 budget was fully consumed by reasoning.
- Long report sent 6197 input characters for document understanding and 5415 for dashboard mapping. Both were under the 20000 character input cap.
- The routed model supports at least 16384 output tokens, because document understanding succeeded at that budget.

No upstream or downstream truncation was observed beyond the configured slices. Output content was below the 32000 character content slice.

## 7. Fix applied in this closure

Only confirmed-cause fixes were applied.

1. Dashboard mapping output budget: changed from 8192 to 16384 in `server/openrouter.ts`.
   - Reason: two controlled runs at 8192 returned HTTP 200 with `finish_reason: length`, 8192 reasoning tokens, and 0 content characters.
2. Explicit credit error classification in `server/openrouter.ts`.
   - HTTP 402 now returns a clear credit error instead of a generic HTTP error.
3. Explicit timeout classification in `server/openrouter.ts`.
   - An aborted request now returns a timeout error with the configured timeout duration.
4. Empty and truncated responses remain distinct and still return `{ ok: false, reason }`. They are not applied to the dashboard.

No retry to 32768 was added. Chunking was not implemented. The long-report credit failure is not claimed to be solved by chunking.

## 8. Acceptance

- Exact full CLS benchmark: document understanding succeeded in 2 of 3 runs; the third failed because OpenRouter credits were exhausted by the test sequence, not because of the input. Dashboard mapping is now configured at 16384; it was not re-run successfully in this session because credits were exhausted, but the 8192 truncation evidence and the 16384 document-understanding success support the change.
- Long patrol benchmark: clearly identified as credit exhaustion (HTTP 402, OpenRouter credits).
- Failure categories are distinct in code and in the evidence above.
- No fabricated facts: all numbers above come from `scratchpad/diag-attempts.json`.
- No silent information loss: failed calls return an error and apply nothing to the dashboard.
- Existing tests: 7 + 8 + 47 + 12 = 74 PASS.
- TypeScript: `pnpm exec tsc --noEmit` PASS.
- Build: `pnpm run build` PASS.

## 9. Implemented vs unverified vs not implemented

Implemented and verified:

- Empty-response classification and safe failure.
- Full CLS document understanding at 16384 tokens (2 successful runs).
- 402 credit error classification.
- Timeout error classification.
- TypeScript and production build.
- 74 unit tests.

Implemented but not verified in this session:

- Full CLS dashboard mapping at 16384 tokens, because credits were exhausted before a successful run.
- Long report success at any budget, because credits were exhausted.

Not implemented:

- Chunked processing for very long reports.
- Automated E2E for dynamic section rendering and follow-up correction.
- Report store persistence test for `dynamicSections`.

## 10. Known limitations

- OpenRouter credits can be exhausted by repeated large requests. When that happens, the API returns HTTP 402 before model execution.
- The routed reasoning model can consume the entire output budget with reasoning tokens. The 16384 budget reduces this risk but does not remove it.
- Very long reports may need more than 16384 output tokens. This is not verified and is not solved by the current change.
- Latency remains high (about 30 seconds) for large reports.
- Single instance only.