# M1-T05: Extract page skeleton (title, headings, meta, intro) for domain classification

## Deliverable: Content script extracts a lightweight page skeleton from the current page and logs it to console — ready to send to Phase 1 API call

### Context
PRD deliverable D1.3a. Architecture §10.4 (domain/infra split for content extraction).
PRD: `docs/project/prd-context-reader.md` — Section 3.1 Phase 1 specification.

Phase 1 domain classification needs: title, URL, headings (h1-h4), first 3 paragraphs, meta description. This must be lightweight (~500 tokens) so the API call is fast and cheap. The extraction rules (what to skip, what to include) are domain logic; the DOM walking is infra.

### Key Decisions and Principles
- **Domain/infra split** — ExtractionRules in platform/domain/content-extraction/ (pure logic, testable without browser). DomExtractor in platform/infra/content-extraction/ (walks the DOM). (§10.4, SoC-004)
- **PageSkeleton value object** — `{ title, url, headings: string[], introText: string, metaDescription: string }` in platform/domain/
- **~500 token target** — truncate intro paragraphs if needed to stay under budget
- **Skip nav/ads/footer** — extraction rules define skip zones: `<nav>`, `<footer>`, `<aside>`, `<header>` (site header, not article header)
- **Runs in content script** — content script has DOM access

### Delivers
User clicks "Scan This Page" → content script extracts PageSkeleton → logs structured object to console. No API call yet — that's M2.

### Acceptance Criteria
- Given a blog post with title, headings, and paragraphs When extraction runs Then PageSkeleton contains the page title, URL, all h1-h4 headings in order, first 3 body paragraphs, and meta description
- Given a page with no `<article>` tag When extraction runs Then extractor falls back to `<main>` or `<body>`, still extracts meaningful content
- Given a page with no headings When extraction runs Then PageSkeleton.headings is an empty array (not null, not error)
- Given a page with no meta description When extraction runs Then PageSkeleton.metaDescription is empty string
- Given a page where first 3 paragraphs exceed 500 tokens When extraction runs Then introText is truncated to ~500 tokens (word boundary, not mid-word)
- Given a page with heavy nav/sidebar/footer content When extraction runs Then those elements are skipped — only main content area is extracted

### Dependencies
- M1-T01 (Chrome extension scaffold — content script)

### Related Code
- `src/platform/domain/content-extraction/extraction-rules.ts` — NEW: skip zones, token cap, content area detection rules
- `src/platform/domain/content-extraction/page-content.ts` — NEW: PageSkeleton type definition
- `src/platform/infra/content-extraction/dom-extractor.ts` — NEW: extractPageSkeleton() method

### Verification
```
Test on 5 pages, inspect console output:
1. Tech blog (e.g., engineering blog post) → title, headings, intro captured
2. Wikipedia article → title, section headings, intro captured
3. News article → title, meta, intro captured (nav/ads skipped)
4. Docs page (e.g., MDN) → title, API headings captured
5. Minimal page (no headings, no meta) → graceful: empty arrays, empty strings
```
