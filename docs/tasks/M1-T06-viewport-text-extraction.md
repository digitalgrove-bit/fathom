# M1-T06: Extract visible viewport text as paragraph-aligned chunks capped at 1500 tokens

## Deliverable: Content script extracts the visible viewport text plus 2 viewport-heights of buffer, split into paragraph-boundary-aligned chunks each ≤1500 tokens

### Context
PRD deliverable D1.3b. Architecture §10.4 (domain/infra split for content extraction).
PRD: `docs/project/prd-context-reader.md` — Section 3.1 Phase 2 specification, progressive scan spec.

Phase 2 term detection processes text in chunks. Each chunk must align to paragraph boundaries (never split mid-sentence), stay ≤1500 tokens, and skip content inside code blocks, nav, footer, etc. This task extends the content extraction created in M1-T05.

### Key Decisions and Principles
- **Paragraph boundary alignment** — chunks split on `<p>`, `<li>`, `<h*>` element boundaries. Never mid-sentence. (PRD progressive scan spec)
- **1500 token cap per chunk** — if a single paragraph exceeds 1500 tokens, it becomes its own chunk (don't split mid-paragraph)
- **Skip zones** — same as skeleton extraction: `<code>`, `<pre>`, `<script>`, `<style>`, `<nav>`, `<footer>` (PRD §3.1)
- **ContentChunk value object** — `{ text, paragraphIndex, estimatedTokens, elementRefs }` in platform/domain/
- **Buffer = 2 viewport heights** — extract content from: (scroll position - 0) to (scroll position + 3 * viewport height)
- **Rough token estimate** — use word count * 1.3 as token approximation (good enough for chunking, exact count not needed)

### Delivers
User clicks "Scan This Page" → content script extracts viewport chunks → logs array of ContentChunk objects to console showing text, paragraph index, and estimated tokens per chunk.

### Acceptance Criteria
- Given a page with 10 paragraphs visible When extraction runs Then returns array of ContentChunk objects covering visible text + 2 viewport-heights buffer
- Given a paragraph with 200 words (~260 tokens) When chunked Then it is grouped with adjacent paragraphs into a chunk ≤1500 tokens
- Given a single paragraph with 2000 words (~2600 tokens) When chunked Then it becomes its own chunk (exceeds cap but we don't split mid-paragraph)
- Given content inside `<pre>` or `<code>` blocks When extraction runs Then that text is excluded from chunks
- Given a very short page (3 short paragraphs) When extraction runs Then returns a single chunk containing all content
- Given extraction runs When inspecting each chunk Then every chunk has estimatedTokens ≤ 1500 (except single oversized paragraphs)
- Given extraction runs When inspecting chunk boundaries Then no chunk starts or ends mid-sentence

### Dependencies
- M1-T05 (Page skeleton extraction — creates the content-extraction platform modules)

### Related Code
- `src/platform/domain/content-extraction/extraction-rules.ts` — extend with chunk boundary rules, token cap
- `src/platform/domain/content-extraction/page-content.ts` — add ContentChunk type
- `src/platform/infra/content-extraction/dom-extractor.ts` — add extractViewportChunks() method

### Verification
```
Test on 3 pages, inspect console output:
1. Long article (5000+ words) → multiple chunks, each ≤1500 tokens, paragraph-aligned
2. Short article (300 words) → single chunk
3. Article with code blocks → code content excluded from chunks
4. Check: no chunk text starts/ends mid-sentence
5. Check: total text across all chunks covers visible viewport + ~2 screens
```
