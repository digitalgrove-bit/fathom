# M3-T01: Build popover component showing definition, bridge sentence, and resource links

## Deliverable: Hovering or clicking an underlined term shows a styled popover with the term definition, "in this article" bridge, and resource links section

### Context
PRD deliverable D3.1. Architecture §10.8 (popover feature: queries, domain, infra).
PRD: `docs/project/prd-context-reader.md` — Section 3.3 for popover mockup and interaction model.

The popover is the core reading experience — the thing users actually interact with. It displays the definition stored in ScanSession for the hovered/clicked term. This task covers the UI component and interaction model. Resource link validation is M3-T02.

### Key Decisions and Principles
- **Popover is a feature, not annotation** — separate from how terms are underlined. Changes independently. (§10.8)
- **queries/get-term-definition** — read-only, no mutation. Looks up term by ID from ScanSession.definedTerms (SoC-008)
- **PopoverContent value object** — term, expansion, definition, bridgeSentence, resources[] (tactical-DDD #8)
- **Position via getBoundingClientRect()** — flips above/below to stay in viewport
- **One popover at a time** — hovering a new term dismisses the previous popover
- **300ms hover delay** on desktop — prevents popover spam when mousing across text
- **Click to pin** — click/tap makes popover stay until explicitly dismissed

### Delivers
User hovers over underlined term → popover appears after 300ms with term name, expansion (if acronym), plain-English definition, "In this article" bridge sentence, and resource links section. Click to pin, Escape to dismiss, click outside to dismiss.

### Acceptance Criteria
- Given user hovers over a `<mark class="cr-term">` element When 300ms passes Then popover appears positioned near the term
- Given user hovers for <300ms then moves away When checking Then no popover appears
- Given popover is visible When user moves mouse away from both term and popover Then popover dismisses
- Given user clicks a term When popover appears Then it stays visible until Escape or click-outside
- Given term is near bottom of viewport When popover positions Then it flips above the term
- Given term is near top of viewport When popover positions Then it appears below the term
- Given two terms are close together When user hovers from one to another Then first popover dismisses, second appears (only one visible)
- Given popover content When inspecting Then shows: term name (bold), expansion if acronym, definition (2-3 sentences), "In this article:" bridge, resource links section
- Given user presses Escape When popover is visible Then popover dismisses
- Given user clicks outside popover and term When popover is pinned Then popover dismisses

### Dependencies
- M2-T04 (ScanSession — stores term data to look up)
- M2-T05 (DOM annotation — creates the `<mark>` elements to attach events to)

### Related Code
- `src/features/popover/queries/get-term-definition.ts` — NEW: read term from ScanSession
- `src/features/popover/domain/popover-content.ts` — NEW: PopoverContent value object
- `src/styles/content.css` — extend with `.cr-popover` styles matching mockup

### Verification
```
1. Scan a page → hover over underlined term → popover appears after ~300ms
2. Check popover content: term name, definition, bridge sentence all present
3. Move mouse away → popover dismisses
4. Click a term → popover stays → press Escape → dismisses
5. Hover near bottom of page → popover flips above
6. Hover two terms quickly → only one popover visible at a time
7. Visual match against PRD §3.3 mockup
```
