# M2-T04: Implement ScanSession state machine aggregate in platform/domain

## Deliverable: ScanSession aggregate with typed states (Idle → Classifying → Scanning → Complete → Error) enforcing invariants, stored in chrome.storage.local

### Context
PRD: `docs/project/prd-context-reader.md` — progressive scan spec, error handling.
Architecture §10.6 (ScanSession aggregate with typed state machine).

ScanSession is the central state that all three features interact with. It tracks: current scan phase, domain classification result, all detected terms, previously_defined list for dedup, which chunks have been scanned, and errors. All extension contexts (popup, service worker, content script) read/write it via chrome.storage.local.

### Key Decisions and Principles
- **Typed state union** — each state is a distinct interface. Fields are guaranteed to exist at the right state (tactical-DDD #6). e.g., domainContext only exists in ScanningScan (guaranteed from Phase 1).
- **Aggregate enforces invariants** — can't start Phase 2 without classification, can't add duplicate terms, only one pending chunk at a time (tactical-DDD #7)
- **Stored in chrome.storage.local** — serialized as JSON, read/written from all contexts
- **Pure domain logic** — ScanSession module contains NO chrome.storage calls. A separate infra persistence layer handles serialization. (SoC-004)
- **State transitions via methods** — `startClassification()`, `completeClassification(result)`, `startChunkScan(chunkId)`, `completeChunkScan(terms)`, `markComplete()`, `setError(type, message)`

### Delivers
ScanSession aggregate that can be created, transitioned through states, and serialized/deserialized. All invariants enforced at the type level and via runtime checks. Persistence layer stores/retrieves from chrome.storage.local.

### Acceptance Criteria
- Given a new ScanSession When created Then state is IdleScan
- Given IdleScan When startClassification(pageUrl) called Then transitions to ClassifyingScan
- Given ClassifyingScan When completeClassification(domainContext) called Then transitions to ScanningScan with domainContext guaranteed
- Given ScanningScan When startChunkScan(chunkId) called while pendingChunkId is null Then pendingChunkId set
- Given ScanningScan When startChunkScan(chunkId) called while pendingChunkId is NOT null Then throws error (only one in-flight)
- Given ScanningScan When completeChunkScan(terms) called Then terms added to definedTerms, term texts added to previouslyDefined, pendingChunkId cleared, termCount updated
- Given ScanningScan When adding a term already in previouslyDefined Then term is silently skipped (no duplicate)
- Given any state When setError(type, message) called Then transitions to ErrorScan with error details
- Given ScanSession in any state When serialized to JSON Then can be deserialized back to same state with all data intact
- Given ScanSession When stored in chrome.storage.local Then all three contexts can read the current state

### Dependencies
- M1-T01 (Chrome extension scaffold — chrome.storage available)

### Related Code
- `src/platform/domain/scan-session/scan-session.ts` — NEW: aggregate with state transitions
- `src/platform/domain/scan-session/scan-states.ts` — NEW: typed state union (Idle | Classifying | Scanning | Complete | Error)
- `src/platform/infra/scan-session/scan-session-storage.ts` — NEW: chrome.storage.local persistence

### Verification
```
1. Unit test: create → startClassification → completeClassification → state is ScanningScan with domainContext
2. Unit test: try startChunkScan with pendingChunk already set → throws
3. Unit test: add duplicate term → silently skipped, previouslyDefined unchanged
4. Unit test: serialize → deserialize → state matches
5. Integration: store in chrome.storage.local → read from service worker and content script → same state
```
