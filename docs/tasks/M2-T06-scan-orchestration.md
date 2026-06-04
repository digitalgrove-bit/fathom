# M2-T06: Wire end-to-end scan pipeline: click → classify → detect → annotate

## Deliverable: Clicking "Scan This Page" runs the full pipeline: extract content → classify domain → detect terms → annotate DOM → update popup with term count

### Context
PRD deliverable D2.4. Architecture §10.6 (ScanSession orchestrates), §10.9 (message passing).
PRD: `docs/project/prd-context-reader.md` — Section 3.1 full pipeline.

This is the integration task — wires all previous M1 and M2 work into a single user flow. The service worker orchestrates: receives START_SCAN → asks content script for extracted content → calls Phase 1 → calls Phase 2 → sends terms to content script for annotation → updates ScanSession throughout.

### Key Decisions and Principles
- **Service worker orchestrates** — it's the coordinator between content script (DOM) and API calls (§10.9)
- **ScanSession state machine drives transitions** — each step updates ScanSession state (§10.6)
- **Message passing protocol** — START_SCAN (popup→SW), EXTRACT_CONTENT (SW→CS), SCAN_UPDATE (SW→CS with terms), status updates via chrome.storage (§10.9)
- **<5 seconds end-to-end** for ~2000 word article (Phase 1 ~2s + Phase 2 ~3s)
- **Double-click protection** — if scan is already in progress (ScanSession not Idle), ignore START_SCAN

### Delivers
Full scan pipeline working end-to-end: user clicks button → sees loading state → terms appear underlined on page → popup shows term count and domain → ScanSession in Complete state.

### Acceptance Criteria
- Given user clicks "Scan This Page" When pipeline completes Then terms are underlined on the page AND popup shows "X terms found" and detected domain
- Given user clicks scan When checking ScanSession states Then transitions: Idle → Classifying → Scanning → Complete
- Given a ~2000 word article When timing the full scan Then completes in <5 seconds
- Given user clicks scan while scan is in progress When checking behavior Then second click is ignored
- Given user navigates to a different page during scan When checking behavior Then in-flight API calls are cancelled (AbortController)
- Given Phase 1 fails When checking behavior Then Phase 2 still runs with "general" domain context
- Given Phase 2 fails When checking behavior Then whatever terms were already detected are still annotated (partial success)
- Given pipeline completes When popup shows results Then term count matches number of annotated terms on page

### Dependencies
- M1-T07 (Popup scan button — triggers START_SCAN)
- M2-T02 (Domain classification API)
- M2-T03 (Term detection API)
- M2-T04 (ScanSession state machine)
- M2-T05 (DOM annotation)

### Related Code
- `src/shell/service-worker.ts` — orchestration logic: listen for START_SCAN, coordinate pipeline steps
- `src/shell/content-script.ts` — listen for EXTRACT_CONTENT and SCAN_UPDATE messages
- `src/platform/domain/scan-session/scan-session.ts` — state transitions throughout pipeline

### Verification
```
1. Open tech blog → click "Scan This Page" → terms appear underlined within 5 seconds
2. Check popup → shows term count and domain (e.g., "8 terms found, Domain: Networking")
3. Check ScanSession in chrome.storage → state is "complete"
4. Double-click scan button → only one scan runs
5. Navigate away mid-scan → no errors, no orphaned state
6. Disconnect network before Phase 1 → Phase 2 runs with general context, terms still detected
7. Test on 3 different pages → all produce reasonable results
```
