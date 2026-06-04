# ContextReader Task Board

PRD: `docs/project/prd-context-reader.md`

## Parallel Session Plan

After M1-T01 (scaffold) is complete, launch 4 concurrent sessions:

```
SESSION 1: Extension Infrastructure (Track A)
──────────────────────────────────────────────
M1-T01 Scaffold Chrome extension  ← START HERE (all sessions wait for this)
  → M1-T02 API key entry form UI
    → M1-T03 API key storage
      → M1-T04 API key validation + Claude client
        → M2-T06 Scan orchestration (integration — needs all other sessions' work)

SESSION 2: AI Pipeline (Track B)
─────────────────────────────────
M2-T01 Prompt design + seed corpus  ← CAN START IMMEDIATELY (no code dependency)
  → M2-T02 Domain classification API call
    → M2-T03 Term detection API call

SESSION 3: DOM & Content (Track C)
──────────────────────────────────
(waits for M1-T01)
M1-T05 Page skeleton extraction
  → M1-T06 Viewport chunk extraction
    → M2-T05 DOM annotation (underline terms)
      → M3-T01 Popover component

SESSION 4: State Management (Track D)
──────────────────────────────────────
(waits for M1-T01)
M2-T04 ScanSession state machine aggregate
  → (feeds into M2-T06 orchestration in Session 1)
```

### Integration point: M2-T06
All four sessions converge at M2-T06 (scan orchestration). This task wires
everything together. It should be the LAST task started, after Sessions 2-4
have completed their work.

---

## M1: Extension shell with BYOK setup and content extraction

| Task | Name | Status | Session | Depends On |
|------|------|--------|---------|------------|
| M1-T01 | Scaffold Chrome MV3 extension | TODO | 1 (then all) | — |
| M1-T02 | API key entry form UI | TODO | 1 | T01 |
| M1-T03 | API key storage (chrome.storage.local) | TODO | 1 | T01, T02 |
| M1-T04 | API key validation + Claude client | TODO | 1 | T01-T03 |
| M1-T05 | Page skeleton extraction | TODO | 3 | T01 |
| M1-T06 | Viewport chunk extraction | TODO | 3 | T05 |
| M1-T07 | Popup scan button wiring | TODO | 1 | T01-T06 |

## M2: AI-powered domain classification and term detection

| Task | Name | Status | Session | Depends On |
|------|------|--------|---------|------------|
| M2-T01 | Prompt design + seed corpus | TODO | 2 | — (start immediately) |
| M2-T02 | Domain classification API (Phase 1) | TODO | 2 | M1-T04, M1-T05, M2-T01 |
| M2-T03 | Term detection API (Phase 2) | TODO | 2 | M1-T04, M1-T06, M2-T01-T02 |
| M2-T04 | ScanSession state machine | TODO | 4 | M1-T01 |
| M2-T05 | DOM annotation (underline terms) | TODO | 3 | M1-T01, M2-T03 |
| M2-T06 | End-to-end scan orchestration | TODO | 1 | ALL M1+M2 tasks |

## M3: Popover definitions with resource links

| Task | Name | Status | Session | Depends On |
|------|------|--------|---------|------------|
| M3-T01 | Popover component | TODO | 3 | M2-T04, M2-T05 |
| M3-T02 | Resource link validation | TODO | _TBD_ | M3-T01 |
| M3-T03 | "Learn more" action | TODO | _TBD_ | M3-T01 |

## M4: Progressive scanning and scroll behavior
_Tasks to be created_

## M5: Error handling and polish
_Tasks to be created_

## M6: Real-world beta testing
_Tasks to be created_

## M7: Chrome Web Store deployment
_Tasks to be created_
