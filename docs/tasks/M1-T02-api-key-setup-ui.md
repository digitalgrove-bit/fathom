# M1-T02: Add API key entry form to extension popup with masked input

## Deliverable: User sees a setup screen in the popup where they can enter their Claude API key, with the key masked and a "Save & Start" button

### Context
PRD deliverable D1.2 (split — this is the UI portion). Architecture §10.1 (popup in shell layer), §10.3 (platform/infra/config for key storage).
PRD: `docs/project/prd-context-reader.md` — see Section 6, D4 for BYOK mockup.

The popup has two states: (1) setup screen (no key saved) showing the key entry form, (2) main screen (key saved) showing "Scan This Page" button. This task handles the setup screen UI only. Storage is M1-T03.

### Key Decisions and Principles
- **Popup is thin shell** — it's UI wiring only, no business logic (§10.1)
- **Setup screen shows ONLY when no key is saved** — check chrome.storage.local on popup open
- **Key is masked** — use `<input type="password">` for the API key field
- **Match the mockup** — see PRD Section 6, D4 for the BYOK setup screen layout
- **Privacy messaging** — display "Your key is stored locally and never sent to our servers. API calls go directly to Anthropic."

### Delivers
User clicks extension icon → if no API key saved, sees setup form with: masked input field, privacy message, "Save & Start" button. Button click triggers save event (actual storage in M1-T03).

### Acceptance Criteria
- Given no API key in chrome.storage.local When user clicks extension icon Then popup shows the setup screen with key input field
- Given setup screen is visible When user types in the input field Then characters are masked (dots/bullets)
- Given setup screen is visible When user sees the form Then privacy message "Your key is stored locally..." is displayed below the input
- Given setup screen is visible When user clicks "Save & Start" with empty input Then form shows inline error "API key is required"
- Given setup screen is visible When user pastes a key with leading/trailing whitespace Then whitespace is trimmed before any save event fires
- Given an API key IS saved in chrome.storage.local When user clicks extension icon Then popup shows the main screen (placeholder with "Scan This Page" button), NOT the setup screen

### Dependencies
- M1-T01 (Chrome extension scaffold with popup)

### Related Code
- `src/shell/popup/popup.html` — popup HTML
- `src/shell/popup/popup.ts` — popup logic
- `src/shell/popup/popup.css` — popup styles

### Verification
```
1. Load extension with no key in storage → click icon → setup form visible
2. Type in field → characters masked
3. Click "Save & Start" with empty field → error shown
4. Paste "  sk-ant-123  " → verify trimmed (check via console.log on save event)
5. Manually set a key in chrome.storage.local via DevTools → reopen popup → main screen shown
```
