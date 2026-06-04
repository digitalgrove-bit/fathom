# M1-T04: Validate API key on save with a lightweight Anthropic API call

## Deliverable: When user saves an API key, make a small test call to the Anthropic API to verify the key works before storing it

### Context
PRD deliverable D1.2 (split — this is the validation portion). Architecture §10.3 (key validation on save).
PRD: `docs/project/prd-context-reader.md`

Bad keys should fail fast at setup time, not when the user tries their first scan. This task also establishes the Claude API client in platform/infra/external-clients/anthropic/.

### Key Decisions and Principles
- **Validate before storing** — don't save an invalid key. User gets immediate feedback.
- **Lightweight call** — send a minimal prompt (e.g., "Say hello" with max_tokens: 10) to verify auth. Not a real scan.
- **Claude client lives in platform/infra/external-clients/anthropic/** — generic API wrapper (SoC-011). This task creates it.
- **Error classification** — distinguish: invalid key (401), rate limited (429), network error, unexpected error. Show appropriate message for each.
- **Service worker makes the call** — content scripts can't due to CORS. Popup sends message to service worker, service worker validates, replies with result.

### Delivers
User enters API key → clicks "Save & Start" → popup shows "Validating..." → service worker makes test API call → on success: key stored, popup switches to main screen → on failure: error message shown, key NOT stored.

### Acceptance Criteria
- Given user enters a valid API key When they click "Save & Start" Then popup shows "Validating..." spinner, then switches to main screen within 5 seconds
- Given user enters an invalid API key (bad format or revoked) When they click "Save & Start" Then popup shows "Invalid API key. Please check your key and try again." Key is NOT stored.
- Given user enters a valid key but network is offline When they click "Save & Start" Then popup shows "Network error. Please check your connection and try again."
- Given user enters a valid key but hits rate limit When they click "Save & Start" Then popup shows "API rate limited. Please wait a moment and try again."
- Given validation is in progress When user clicks "Save & Start" again Then button is disabled (no double-submit)

### Dependencies
- M1-T01 (Chrome extension scaffold — service worker)
- M1-T02 (API key setup UI — save trigger + loading state)
- M1-T03 (API key storage — to store the validated key)

### Related Code
- `src/platform/infra/external-clients/anthropic/claude-client.ts` — NEW: generic Claude API wrapper. Methods: `validateKey(key: string): Promise<ValidationResult>`, future: `classifyPage(...)`, `detectTerms(...)`
- `src/shell/service-worker.ts` — handles validation message from popup
- `src/shell/popup/popup.ts` — sends validation request, shows loading/error states

### Verification
```
1. Enter valid Anthropic API key → "Validating..." → popup switches to main screen → key in storage
2. Enter "sk-ant-INVALID" → error message → key NOT in storage
3. Disconnect network → enter valid key → network error message
4. Spam-click "Save & Start" → only one request fires (check network tab)
5. Verify claude-client.ts is in platform/infra/external-clients/anthropic/ (not in features/)
```
