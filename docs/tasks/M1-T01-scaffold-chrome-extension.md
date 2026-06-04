# M1-T01: Scaffold Chrome Manifest V3 extension with service worker and content script

## Deliverable: Installable Chrome extension with icon in toolbar, popup that opens on click, service worker running, and content script injecting into pages

### Context
PRD deliverable D1.1. Architecture §10.1 defines three shell entry points: service-worker.ts, content-script.ts, popup/.
PRD: `docs/project/prd-context-reader.md`
Architecture: §10.1 (shell layer), §10.2 (permissions), §10.10 (build/bundle)

This is the foundation — every other task depends on this scaffold existing.

### Key Decisions and Principles
- **Manifest V3 only** — MV2 is dead on Chrome. Use `"manifest_version": 3`
- **Minimal permissions** — `activeTab` + `storage` only. No `host_permissions`. This is firm — adding permissions later requires re-review. (§10.2)
- **Three separate bundles** — service-worker.js, content-script.js, popup.js. MV3 requires distinct scripts per execution context (§10.10)
- **TypeScript** — all source in `src/`, compiled to `dist/`
- **Shell layer only** — no business logic in this task. Service worker, content script, and popup are empty wiring

### Delivers
User loads unpacked extension in chrome://extensions → sees ContextReader icon in toolbar → clicks icon → popup opens (empty placeholder). Service worker runs in background (visible in chrome://extensions details). Content script injects into any page on `activeTab` click.

### Acceptance Criteria
- Given Chrome with Developer Mode enabled When user loads the `dist/` folder as unpacked extension Then extension appears in toolbar with icon, no console errors
- Given extension is installed When user clicks the extension icon Then a popup HTML page opens
- Given extension is installed When user opens chrome://extensions and clicks "service worker" link Then DevTools shows service worker running with no errors
- Given extension is installed and user clicks icon on a page When inspecting the page console Then content script has logged "ContextReader content script loaded"
- Given manifest.json When inspecting permissions Then only `activeTab` and `storage` are declared, no `host_permissions`

### Dependencies
- None — this is the first task

### Related Code
- No existing code — greenfield project
- Reference: Chrome MV3 docs for manifest.json schema, service worker registration, content script declaration

### Verification
```bash
# Build
npm run build

# Load in Chrome
# 1. Open chrome://extensions
# 2. Enable Developer Mode
# 3. Click "Load unpacked" → select dist/
# 4. Verify: icon appears, no errors
# 5. Click icon → popup opens
# 6. Open any page → click icon → check page console for content script log
# 7. Check service worker link in chrome://extensions details
```
