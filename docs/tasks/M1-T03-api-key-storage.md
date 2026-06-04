# M1-T03: Store and retrieve API key in chrome.storage.local

## Deliverable: API key persists across browser sessions via chrome.storage.local, with a domain contract (interface) in platform/domain and implementation in platform/infra

### Context
PRD deliverable D1.2 (split — this is the storage portion). Architecture §10.3 (platform/infra/config/api-key-storage.ts).
PRD: `docs/project/prd-context-reader.md`

The API key must be accessible from the service worker (for API calls) and the popup (to check if key exists). chrome.storage.local is the right mechanism — it's accessible from all extension contexts and encrypted at rest by Chrome.

### Key Decisions and Principles
- **Domain contract + infra implementation** — `ApiKeyStore` interface in platform/domain/, implementation in platform/infra/config/ (SoC-004: domain never does I/O)
- **chrome.storage.local, not localStorage** — localStorage is popup-only; chrome.storage.local is accessible from service worker + content script + popup
- **Never synced** — use `storage.local`, NOT `storage.sync` (key should never leave the device)
- **Key stored as-is** — no additional encryption layer (Chrome already encrypts storage.local at rest)

### Delivers
When user enters a key in the setup form and clicks "Save & Start", the key is persisted to chrome.storage.local. Service worker and popup can both read it. Key survives browser restart.

### Acceptance Criteria
- Given user enters a valid key and clicks "Save & Start" When save completes Then key is stored in chrome.storage.local under a namespaced key (e.g., `cr_api_key`)
- Given a key is stored When service worker calls `apiKeyStore.getKey()` Then the stored key is returned
- Given a key is stored When user closes and reopens Chrome Then key is still retrievable
- Given no key is stored When any context calls `apiKeyStore.getKey()` Then returns `null` (not undefined, not empty string)
- Given a key is stored When user opens popup settings and enters a new key Then old key is overwritten
- Given a key is stored When user clicks a "Remove key" action (settings gear) Then key is deleted from storage, popup reverts to setup screen

### Dependencies
- M1-T01 (Chrome extension scaffold)
- M1-T02 (API key setup UI — for the save trigger)

### Related Code
- `src/platform/domain/config/api-key-store.ts` — interface: `getKey(): Promise<string | null>`, `saveKey(key: string): Promise<void>`, `removeKey(): Promise<void>`
- `src/platform/infra/config/api-key-storage.ts` — implementation using chrome.storage.local

### Verification
```
1. Enter key in popup → check chrome.storage.local via DevTools Application tab → key present
2. Close Chrome entirely → reopen → check storage → key still present
3. Open service worker DevTools → run apiKeyStore.getKey() → returns key
4. Call apiKeyStore.removeKey() → popup reverts to setup screen
5. Enter new key → verify old key overwritten (only one key in storage)
```
