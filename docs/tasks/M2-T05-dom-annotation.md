# M2-T05: Underline detected terms in the DOM with `<mark>` wrappers

## Deliverable: Content script wraps detected terms in `<mark class="cr-term">` elements with underline styling, respecting skip zones and annotation rules

### Context
PRD deliverable D2.3. Architecture §10.7 (annotation feature: commands, domain, infra).
PRD: `docs/project/prd-context-reader.md` — Section 3.3 DOM annotation strategy.

After Phase 2 returns detected terms, the content script must find those terms in the page DOM and wrap them in styled `<mark>` elements. Only first occurrence. Skip terms inside links, buttons, code blocks, etc.

### Key Decisions and Principles
- **Annotation rules in domain/** — skip zones, skip-inside-links rule, single-text-node requirement, first-occurrence-only (SoC-004: pure logic, testable without browser)
- **DOM mutation in commands/ + infra/** — annotate-terms command walks text nodes, term-to-mark mapper creates the `<mark>` element (SoC-001)
- **Namespaced CSS** — all classes prefixed `cr-` to avoid conflicts with page styles. Underline via CSS, not inline styles.
- **data-term-id attribute** — each `<mark>` gets a unique term ID for popover lookup later
- **Only mark complete terms in single text nodes** — if a term spans a DOM boundary (e.g., split across `<span>` tags), skip it. Simpler and avoids breaking page layout.

### Delivers
Content script receives DetectedTerm[] → walks page DOM → wraps first occurrence of each term in `<mark class="cr-term" data-term-id="...">` → terms appear underlined on the page. "Clear Annotations" removes all `<mark>` wrappers.

### Acceptance Criteria
- Given DetectedTerm[] with ["XDP", "eBPF"] When annotate-terms runs Then first occurrence of each term is wrapped in `<mark class="cr-term">`
- Given a term appears 5 times on the page When annotate-terms runs Then only the FIRST occurrence is wrapped
- Given a term appears inside `<a>` tag When annotate-terms runs Then that occurrence is skipped (find next occurrence in normal text)
- Given a term appears inside `<code>`, `<pre>`, `<button>`, `<strong>`, `<em>` When annotate-terms runs Then that occurrence is skipped
- Given a term spans two `<span>` elements ("eB" + "PF") When annotate-terms runs Then that occurrence is skipped (single text node rule)
- Given annotations exist When clear-annotations runs Then all `<mark class="cr-term">` elements are removed, original text content preserved, page looks exactly as before
- Given annotations are applied When inspecting page layout Then no layout shifts, no broken elements, page renders identically except for underlines
- Given annotations are applied When inspecting the `<mark>` element Then it has `class="cr-term"` and `data-term-id` attribute

### Dependencies
- M1-T01 (Chrome extension scaffold — content script)
- M2-T03 (Term detection — provides DetectedTerm[])

### Related Code
- `src/features/annotation/commands/annotate-terms.ts` — NEW: walks DOM, applies annotations
- `src/features/annotation/commands/clear-annotations.ts` — NEW: removes all cr-term marks
- `src/features/annotation/domain/annotation-rules.ts` — NEW: skip zones, first-occurrence, single-text-node
- `src/features/annotation/infra/mappers/term-to-mark.ts` — NEW: creates `<mark>` DOM element
- `src/styles/content.css` — NEW: `.cr-term { text-decoration: underline; text-decoration-color: #4a90d9; cursor: pointer; }`

### Verification
```
1. Mock DetectedTerm[] with 3 terms → run annotate-terms → first occurrence of each underlined
2. Check: term inside <a> tag NOT annotated, next occurrence in <p> IS annotated
3. Check: term inside <code> block NOT annotated
4. Run clear-annotations → all underlines removed, page intact
5. Inspect DOM: <mark class="cr-term" data-term-id="..."> wrapping each term
6. Inspect layout: no visible shifts before/after annotation
```
