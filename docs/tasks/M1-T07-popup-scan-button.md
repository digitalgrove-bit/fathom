# M1-T07: Add "Scan This Page" button to popup that triggers content extraction

## Deliverable: Popup main screen shows a "Scan This Page" button that, when clicked, triggers content extraction in the content script and shows a loading state

### Context
PRD deliverable D1.4. Architecture §10.1 (popup in shell layer), §10.9 (message passing).
PRD: `docs/project/prd-context-reader.md` — Section 3.4 for popup mockup.

This wires the popup to content extraction. Clicking the button sends a message to the content script, which runs extraction and logs results. The loading state gives the user feedback while extraction runs. No AI calls yet — that's M2.

### Key Decisions and Principles
- **Popup is thin shell** — button click dispatches a message, doesn't run extraction logic itself (§10.1)
- **Message passing** — popup → service worker → content script (§10.9). Popup sends START_SCAN, service worker forwards to content script via chrome.tabs.sendMessage
- **Loading state** — button text changes to "Scanning..." and is disabled while extraction runs. Reverts when extraction completes (or errors).
- **Match mockup** — see PRD Section 3.4. Show extension name "ContextReader" at top, settings gear icon, scan button prominently displayed.

### Delivers
User clicks extension icon → popup shows "ContextReader" header + "Scan This Page" button → user clicks button → button shows "Scanning..." → content script runs extraction → button reverts to "Scan This Page" and console shows extracted content.

### Acceptance Criteria
- Given API key is saved and popup opens When user sees main screen Then "Scan This Page" button is prominently displayed
- Given user clicks "Scan This Page" When extraction is running Then button shows "Scanning..." and is disabled
- Given extraction completes When content script sends results back Then button reverts to "Scan This Page" (re-enabled)
- Given user clicks "Scan This Page" on a page When checking content script console Then PageSkeleton and ContentChunk[] are logged
- Given user rapidly clicks the button twice When first click is in progress Then second click is ignored (button disabled)
- Given popup header When inspecting Then shows "ContextReader" with settings gear icon

### Dependencies
- M1-T01 (Chrome extension scaffold)
- M1-T02 (API key setup UI — popup state switching)
- M1-T03 (API key storage — to check if key exists)
- M1-T05 (Page skeleton extraction)
- M1-T06 (Viewport text extraction)

### Related Code
- `src/shell/popup/popup.ts` — sends START_SCAN message
- `src/shell/service-worker.ts` — receives START_SCAN from popup, forwards to content script
- `src/shell/content-script.ts` — receives message, runs DomExtractor, replies with results

### Verification
```
1. Open a page → click extension icon → see "Scan This Page" button
2. Click button → shows "Scanning..." → reverts after extraction
3. Check page console → PageSkeleton + ContentChunk[] logged
4. Double-click → only one extraction runs
5. Open popup on new tab (chrome://newtab) → button still works (graceful on minimal pages)
```
