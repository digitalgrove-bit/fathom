# PRD: ContextReader — Browser Extension for On-Page Term Intelligence
**Status:** Awaiting Architecture Review

## 1. Problem

**Who:** General web readers encountering technical, specialized, or domain-specific content outside their expertise — a marketer reading an AWS architecture blog, a patient reading a medical journal abstract, a new hire reading internal engineering docs.

**What:** Technical content is written for insiders. Pages are littered with jargon, acronyms, and domain-specific terms that authors assume readers already know. Readers currently must:

1. Select a term → copy → open new tab → paste → search → read → switch back → find where they were
2. Repeat 5-15 times per article
3. Lose reading flow and context each time

**Today's experience:**

```
┌─────────────────────────────────────────────────────┐
│  Article: "Optimizing gRPC Latency with eBPF"      │
│                                                      │
│  The kernel bypasses the traditional TCP/IP stack    │
│  using XDP hooks at the NIC driver level. Combined  │
│  with BPF maps for connection tracking, this        │
│  eliminates the overhead of sk_buff allocation...   │
│                                                      │
│  Reader: "What's XDP? sk_buff? BPF maps?"           │
│                                                      │
│  → Opens 3 tabs                                      │
│  → Loses place in article                            │
│  → Each lookup returns 10-paragraph Wikipedia page   │
│  → Gives up, skims rest of article                   │
└─────────────────────────────────────────────────────┘
```

**With ContextReader:**

```
┌─────────────────────────────────────────────────────┐
│  Article: "Optimizing gRPC Latency with eBPF"      │
│                                                      │
│  The kernel bypasses the traditional TCP/IP stack    │
│  using X̲D̲P̲ hooks at the NIC driver level. Combined  │
│  with B̲P̲F̲ ̲m̲a̲p̲s̲ for connection tracking, this     │
│  eliminates the overhead of s̲k̲_̲b̲u̲f̲f̲ allocation...  │
│                                                      │
│  ┌─────────────────────────────────────┐             │
│  │ XDP (eXpress Data Path)            │             │
│  │                                     │             │
│  │ A Linux kernel framework that lets  │             │
│  │ programs process network packets    │             │
│  │ at the earliest possible point —    │             │
│  │ right when they arrive at the       │             │
│  │ network card, before the OS does    │             │
│  │ its normal processing.              │             │
│  │                                     │             │
│  │ In this article: XDP is used to     │             │
│  │ skip expensive kernel networking    │             │
│  │ layers for faster gRPC calls.       │             │
│  │                                     │             │
│  │ 📖 Linux kernel docs: XDP          │             │
│  │ 📖 eBPF.io: XDP tutorial           │             │
│  └─────────────────────────────────────┘             │
└─────────────────────────────────────────────────────┘
```

**Why it matters:** Reading comprehension drops dramatically when readers encounter unknown terms. Studies show readers who must context-switch to look up terms retain ~40% less of the surrounding content. This tool keeps readers in flow.

## 2. Design Principles

| Principle | What it means | Trade-off |
|-----------|---------------|-----------|
| **Zero-friction reading** | Definitions appear in-place, no navigation away | We accept slightly more visual noise (underlines) for dramatically less context-switching |
| **Context-aware, not generic** | Definitions are tuned to the article's domain — "buffer" means something different in networking vs. audio vs. chemistry | Requires AI to understand the page first, which adds processing time |
| **Reader-level adaptive** | The tool detects what an *average* reader wouldn't know, not what an expert wouldn't know | Some terms may be underlined that a domain expert already knows (mitigated by configurability later) |
| **Non-invasive** | The page looks and feels the same — just with subtle underlines. No layout shifts, no banners, no sidebar | We won't support rich inline annotations or margin notes in v1 |
| **Privacy-first** | Page content is processed but never stored server-side beyond the request lifecycle | We can't build cross-session learning about the user's vocabulary (future consideration) |

## 3. What We're Building

### 3.1 Page Analysis Pipeline

When the user clicks the extension icon (manual trigger — no auto-scan in v1):

```
User clicks extension icon
    │
    ▼
┌──────────────────────────────────────────────────────┐
│  Phase 1: Domain Classification (full page, fast)     │
│  ─────────────────────────────────────────────────── │
│  Extract lightweight page skeleton:                   │
│  - Page title + URL                                   │
│  - All headings (h1-h4)                               │
│  - First 3 paragraphs                                 │
│  - Meta description / tags                            │
│  ≈ 500 tokens → single fast API call                  │
│                                                       │
│  Result: domain classification + audience level        │
│  e.g. "Linux kernel networking, intermediate-advanced" │
└──────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────┐
│  Phase 2: Progressive Term Detection (per viewport)   │
│  ─────────────────────────────────────────────────── │
│  Scan visible viewport + 2 screens of buffer          │
│  WITH domain context from Phase 1 passed along        │
│                                                       │
│  ┌─────────────────────┐                              │
│  │  ░░░ not scanned ░░ │  ← above fold               │
│  ├─────────────────────┤                              │
│  │  VISIBLE VIEWPORT   │  ← scanned immediately      │
│  ├─────────────────────┤                              │
│  │  pre-scanned buffer │  ← scanned (next ~2 screens)│
│  ├─────────────────────┤                              │
│  │  ░░░ not yet ░░░░░░ │  ← scanned on scroll        │
│  └─────────────────────┘                              │
│                                                       │
│  For each chunk:                                      │
│  - Identify unfamiliar terms                          │
│  - Generate context-aware definitions                 │
│  - Generate resource URLs + validate with HEAD request│
│  - "In this article" bridge sentence                  │
└──────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────┐
│  Annotate DOM                                         │
│  - Underline identified terms (first occurrence)      │
│  - Attach hover/click popover                         │
│  - On scroll: scan next chunk, annotate seamlessly    │
└──────────────────────────────────────────────────────┘
```

**Why two phases:** Progressive viewport scanning is fast and cost-efficient, but a single viewport chunk may not contain enough context for accurate domain classification. Phase 1 solves this — a cheap, lightweight sweep of the full page skeleton gives the AI the domain context it needs, so that Phase 2 can accurately judge "what's unfamiliar" even when processing small chunks.

**Progressive scan specification:**
- **Chunk boundary:** Split on paragraph boundaries (`<p>`, `<li>`, `<h*>` elements). Never split mid-sentence.
- **Buffer size:** 1 buffer unit = 1 viewport height. Initial scan = visible viewport + 2 buffer units.
- **Scroll trigger:** 500ms debounce. When user scrolls within 1 buffer unit of unscanned content, fire next chunk scan.
- **Deduplication:** `previously_defined` list is per-session (reset on page reload or "Clear Annotations"). Tracked by term text. If user scrolls back up, existing annotations remain — no re-scan.
- **Skip zones:** Do not annotate terms inside `<code>`, `<pre>`, `<script>`, `<style>`, `<nav>`, `<footer>` elements.
- **Cost estimate:** ~2-3 API calls per typical article (1 classification + 1-2 term detection chunks). Estimated ~$0.01-0.03 per scan at current Claude API pricing.

**Error handling / graceful degradation:**
- Phase 1 classification fails → Phase 2 proceeds with `domain: "general"` context (broader term detection, slightly lower precision)
- Phase 2 chunk fails → skip chunk, retry automatically on next scroll event
- API quota exhausted → extension badge shows warning icon, popover explains "API limit reached" with link to Anthropic dashboard
- Network timeout → 10s timeout per API call, fail gracefully per above rules

### 3.2 Term Detection Rules

**"Average reader" baseline:** A non-specialist adult with general tech literacy — uses apps, browses the web, reads news — but has no domain-specific training. Think: a product manager reading a DevOps blog, or a journalist reading a medical study.

The AI identifies terms that an average reader (per above baseline) would NOT know, including:

| Category | Examples | Detection signal |
|----------|----------|-----------------|
| **Acronyms** | gRPC, eBPF, XDP, CORS | Uppercase patterns, not in common-English dictionary |
| **Technical jargon** | "kernel bypass", "connection tracking", "sk_buff" | Domain-specific vocabulary not used in everyday English |
| **Named concepts** | "CAP theorem", "twelve-factor app" | Proper-noun patterns referencing technical frameworks/theories |
| **Borrowed terms** | "buffer" (in networking context), "hook" (in kernel context) | Common English words used with specialized meaning in this domain |

**NOT detected (by design):**
- Terms the article itself defines in the same paragraph
- Common tech terms that have crossed into mainstream usage ("app", "browser", "download")
- Terms that appear in a glossary section on the same page

### 3.3 Popover UI

```
┌─────────────────────────────────────────┐
│  gRPC                              [×]  │
│  ─────────────────────────────────────  │
│  gRPC (Google Remote Procedure Call)    │
│                                         │
│  A framework for calling functions on   │
│  a remote server as if they were local  │
│  function calls. Uses HTTP/2 and        │
│  Protocol Buffers for fast, structured  │
│  communication between services.        │
│                                         │
│  💡 In this article: gRPC is the       │
│  communication protocol being optimized │
│  for lower latency using eBPF.          │
│                                         │
│  ── Resources ──────────────────────── │
│  📖 grpc.io — Official docs            │
│  📖 "What is gRPC?" — overview guide   │
│                                         │
│          [ Got it ]  [ Learn more → ]   │
└─────────────────────────────────────────┘
```

**Popover anatomy:**
- **Term + expansion** (for acronyms)
- **Plain-English definition** — 2-3 sentences, no jargon in the definition itself
- **"In this article" bridge** — connects the definition to how the term is used on this specific page
- **Resources** — 2-3 links (official docs, tutorials, explainers). Section shows a spinner while HEAD validation runs (1s timeout per link). Links appear as validated; dead links silently omitted. If all links fail, show fallback `Search for "[term]" →` link.
- **Actions** — dismiss, or open expanded view

**DOM annotation strategy:**
- Terms wrapped in `<mark class="cr-term" data-term-id="...">` with namespaced CSS (`cr-` prefix)
- Underline style via CSS, not inline styles — allows user stylesheet override
- Popover positioned via `getBoundingClientRect()`, flips above/below to stay in viewport

**Interaction model:**

| Trigger | Behavior |
|---------|----------|
| **Hover** (desktop) | Popover appears after 300ms delay, dismisses on mouse-out |
| **Click/tap** (mobile + desktop) | Popover appears and stays until explicitly dismissed |
| **Escape / click outside** | Dismisses popover |
| **"Learn more"** | Opens a new tab with the first resource link |

### 3.4 Extension Chrome/UI

```
┌──────────────────────────────┐
│  ContextReader          ⚙️   │
│  ────────────────────────── │
│                              │
│  This page: 12 terms found   │
│  Domain: Linux / Networking  │
│                              │
│  [  Scan This Page  ]        │
│                              │
│  ── Terms Found ──────────  │
│  ✓ XDP                       │
│  ✓ eBPF                      │
│  ✓ gRPC                      │
│  ✓ sk_buff                   │
│  ✓ BPF maps                  │
│  ...                         │
│                              │
│  [ Clear Annotations ]       │
└──────────────────────────────┘
```

### 3.5 AI Integration

**Two-call pattern per viewport chunk:**

**Call 1 — Domain classification (once per page, ~500 tokens input):**
```json
{
  "task": "classify_page",
  "input": {
    "title": "Optimizing gRPC Latency with eBPF",
    "url": "https://example.com/article",
    "headings": ["Background", "eBPF Primer", "XDP Architecture", "..."],
    "intro_paragraphs": ["The kernel bypasses the traditional..."],
    "meta_description": "How we reduced p99 latency by 40%..."
  },
  "expected_output": {
    "domain": "Linux kernel networking / eBPF",
    "audience_level": "intermediate-advanced",
    "key_themes": ["kernel bypass", "packet processing", "performance"]
  }
}
```

**Call 2 — Term detection (per viewport chunk, with domain context):**
```json
{
  "task": "detect_terms",
  "input": {
    "domain_context": {
      "domain": "Linux kernel networking / eBPF",
      "audience_level": "intermediate-advanced"
    },
    "content_chunk": "<visible viewport text + buffer>",
    "previously_defined": ["gRPC", "eBPF"]
  },
  "expected_output": {
    "terms": [
      {
        "term": "XDP",
        "expansion": "eXpress Data Path",
        "definition": "A Linux kernel framework that...",
        "in_context": "In this article, XDP is used to...",
        "resources": [
          { "title": "Linux kernel docs: XDP", "url": "https://..." },
          { "title": "eBPF.io: XDP tutorial", "url": "https://..." }
        ],
        "locations": [
          { "text_offset": 142, "paragraph_index": 2 }
        ]
      }
    ]
  }
}
```

The `previously_defined` field prevents re-defining terms already annotated from earlier chunks as the user scrolls.

**Recommend: Claude API via Anthropic SDK.** Reasons:
- Excellent at structured extraction and classification
- Strong at calibrating "what would an average reader not know" — requires nuanced judgment, not pattern matching
- Can generate the "in this article" bridge sentence that connects definition to page context
- Handles the full pipeline (classify domain → identify terms → generate definitions) in a single call

**Alternative considered:** Local NLP model in the extension. Rejected because term identification requires world knowledge and judgment ("is this term common enough?") that local models can't match. Latency trade-off is acceptable — 2-3 second scan on page load vs. degraded quality.

## 4. What We're NOT Building

| Out of scope | Why |
|-------------|-----|
| **User vocabulary profiles** | "Remember what I already know" requires cross-session storage and adds privacy complexity. Future v2 feature. |
| **Inline rewriting / simplification** | We define terms, we don't rewrite the article. Different product. |
| **Collaborative annotations** | No shared highlights, comments, or social features. |
| **PDF / non-web content** | Browser extension, web pages only. |
| **Multi-language support** | English-only in v1. |
| **Difficulty slider** | "Show me more/fewer terms" is a great v2 feature but adds UI complexity. v1 uses a single calibration: average reader. |
| **Offline mode** | Requires AI API call; no offline support. |
| **Firefox / Safari** | Chrome (and Chromium-based browsers) only in v1. |

## 5. Success Criteria

| Metric | Target | How to measure |
|--------|--------|----------------|
| **Term detection precision** | >85% of underlined terms are genuinely unfamiliar to average readers | User feedback ("I already knew this" dismiss action), sampled manual review |
| **Term detection recall** | >70% of terms that *should* be flagged, are | Manual review of sample pages across domains |
| **Definition quality** | >90% of definitions are accurate and helpful | User feedback thumbs up/down on popovers |
| **Scan latency** | <5 seconds from click to first annotations visible (~2000 word article) | Instrumented timing: Phase 1 + first Phase 2 chunk |
| **User retention** | >40% weekly active after install | Extension analytics |
| **Pages scanned per user per week** | >5 | Extension analytics |

## 6. Resolved Decisions (formerly Open Questions)

### D1: Trigger model → Manual click-to-scan
**Decision:** User clicks the extension icon to activate scanning. No auto-scan in v1.
**Why:** User should explicitly choose when to activate. Keeps API costs predictable, avoids privacy surprises (no page content sent without user intent), and behavior is always predictable.
**v2 consideration:** Smart auto-scan with heuristics as a user-configurable opt-in setting.

### D2: Long page handling → Two-phase progressive scan
**Decision:** Phase 1 classifies the domain using the full page skeleton (title, headings, intro — ~500 tokens). Phase 2 progressively scans viewport chunks with that domain context.
**Why:** Progressive scanning is fast and cost-efficient, but a single viewport chunk alone may lack enough context for accurate domain classification. The lightweight Phase 1 sweep solves this — the AI always knows it's reading a "Linux kernel networking" article even when Phase 2 is processing a chunk that only discusses memory allocation.
**Behavior:** Initial scan covers visible viewport + 2 screens of buffer. Additional chunks scanned on scroll, with previously-defined terms tracked to avoid duplicates.

### D3: Resource links → AI-generated with HEAD validation
**Decision:** The AI generates candidate resource URLs (official docs, tutorials, explainers) as part of the term detection response. The extension validates each URL with a lightweight HEAD request before displaying it. Dead links are silently dropped.
**Why:** The AI has broad knowledge of where documentation lives (e.g., grpc.io for gRPC, kernel.org for Linux APIs). HEAD validation catches stale or hallucinated URLs without blocking the user experience (validation happens async while popover content renders — links appear or are omitted once validated).
**v2 consideration:** Search API integration (Google Custom Search / Bing) for fresher, more diverse resource suggestions.

### D4: API key model → BYOK, freemium to follow
**Decision:** v1 ships with Bring Your Own Key (BYOK). User enters their Claude API key, stored locally in the extension, never sent to any server except the Anthropic API directly.
**Why:** Aligns with privacy-first principle, eliminates backend infrastructure for v1, and targets early adopters comfortable with API keys.
**v2 roadmap:** Freemium model — free tier through a managed proxy backend (with appropriate privacy disclosures), BYOK option retained for power users who prefer direct API access.

```
┌──────────────────────────────────┐
│  ContextReader Setup        ⚙️   │
│  ──────────────────────────────  │
│                                  │
│  Enter your Claude API key:      │
│  [sk-ant-•••••••••••••]         │
│                                  │
│  Your key is stored locally      │
│  and never sent to our servers.  │
│  API calls go directly to        │
│  Anthropic.                      │
│                                  │
│  [ Save & Start ]                │
└──────────────────────────────────┘
```

---

## 7. Milestones

### M1: Extension shell with BYOK setup and content extraction
**Value delivered:** User can install the extension, enter their API key, click "Scan This Page," and see extracted page content logged to the console. The foundation is wired end-to-end — just no AI analysis yet.

#### Deliverables
- **D1.1:** Chrome extension scaffold (Manifest V3)
  - Key scenarios: User installs from unpacked extension, sees extension icon in toolbar
  - Acceptance criteria: Valid manifest.json, service worker loads, popup opens on icon click
  - Verification: Load in chrome://extensions, confirm no errors
  - Architecture: see §10.1 (shell layer: service-worker.ts, popup.ts, content-script.ts), §10.2 (Manifest V3 permissions)

- **D1.2:** BYOK API key setup flow
  - Key scenarios: User enters key → stored in `chrome.storage.local` → persists across sessions. User enters invalid key → clear error message.
  - Edge cases: Empty key submission, key with whitespace, key revoked after storage
  - Acceptance criteria: Key stored securely in local storage, never transmitted except to Anthropic API, setup screen only shows when no key is saved
  - Verification: Enter key, close/reopen browser, confirm key persists. Attempt API call, confirm key is sent only to api.anthropic.com.
  - Architecture: see §10.3 (platform/infra/config for API key storage)

- **D1.3a:** Page skeleton extraction (for Phase 1 domain classification)
  - Key scenarios: User clicks "Scan This Page" → extension extracts title, URL, all headings (h1-h4), meta description, and first 3 paragraphs. Lightweight — designed for ~500 token payload.
  - Edge cases: Pages with no `<article>` tag, pages with no headings, meta tags missing
  - Acceptance criteria: Returns structured object with title, headings array, intro text, meta. Strips nav/ads/footer. Total payload <500 tokens for typical pages. Logs to console for verification.
  - Verification: Test on 5 representative pages (blog, docs, news article, Wikipedia, Stack Overflow).
  - Architecture: see §10.4 (platform/domain/content-extraction for rules, platform/infra/content-extraction for DOM traversal)

- **D1.3b:** Viewport text extraction (for Phase 2 term detection)
  - Key scenarios: Extracts visible viewport text + 2 viewport-heights of buffer, split on paragraph boundaries. Each chunk capped at 1500 tokens.
  - Edge cases: Pages with no `<article>` tag, very short pages (<100 words returns single chunk), pages with heavy ad/nav content
  - Acceptance criteria: Returns array of paragraph-boundary-aligned text chunks. Each chunk ≤1500 tokens. Preserves paragraph boundaries. Skips content inside `<code>`, `<pre>`, `<script>`, `<style>`, `<nav>`, `<footer>`. Logs to console for verification.
  - Verification: Test on 5 representative pages. Verify chunks align to paragraph boundaries. Verify token cap respected.
  - Architecture: see §10.4 (platform/domain/content-extraction for rules, platform/infra/content-extraction for DOM traversal)

- **D1.4:** Extension popup UI (basic)
  - Key scenarios: User clicks icon → sees "Scan This Page" button and settings gear. After scan initiated, button shows loading state.
  - Acceptance criteria: Popup matches mockup (Section 3.4), "Scan This Page" button triggers content extraction, loading state visible during scan
  - Verification: Visual inspection against mockup, click-through test
  - Architecture: see §10.1 (popup lives in shell — thin UI wiring, reads ScanSession, dispatches commands)

### M2: AI-powered domain classification and term detection
**Value delivered:** User clicks "Scan This Page" and sees unfamiliar terms underlined on the page. The two-phase AI pipeline (classify domain → detect terms) is operational.

#### Deliverables
- **D2.0:** Prompt design and seed test corpus
  - Key scenarios: Design and iterate on prompts for both Phase 1 (domain classification) and Phase 2 (term detection + definitions). Build a seed corpus of 20 pages across 5 domains (tech, medical, legal, finance, science) with manually tagged expected terms.
  - Acceptance criteria: Phase 1 prompt reliably returns structured JSON with domain/audience/themes. Phase 2 prompt reliably returns term list with definitions, bridge sentences, and resource URLs. Seed corpus has ≥4 pages per domain with expected terms annotated. Prompt achieves >80% precision on seed corpus before moving to D2.1/D2.2.
  - Verification: Run prompts against seed corpus. Review output quality. Iterate until precision >80%.
  - Architecture: see §10.5 (page-analysis feature domain: prompt templates and response schemas)

- **D2.1:** Phase 1 — Domain classification API call
  - Key scenarios: Page skeleton sent to Claude API → returns domain, audience level, key themes. Works across domains (tech, medical, legal, finance).
  - Edge cases: Mixed-domain pages, very short pages with ambiguous content, API failure → fallback to "general" domain
  - Acceptance criteria: Returns structured JSON matching schema (Section 3.5). Classifies correctly on 8/10 test pages across domains. Completes in <2 seconds. Falls back gracefully on error.
  - Verification: Test against curated set of 10 pages across 5 domains. Log classification results. Verify fallback by simulating API failure.
  - Architecture: see §10.5 (page-analysis commands: classify-domain), §10.3 (platform/infra/external-clients/anthropic)

- **D2.2:** Phase 2 — Term detection API call
  - Key scenarios: Viewport text + domain context sent to Claude API → returns term list with definitions, expansions, bridge sentences, and resource URLs. `previously_defined` list prevents duplicates across chunks.
  - Edge cases: Chunk with no unfamiliar terms (return empty list), chunk with 20+ terms (cap at reasonable limit), term appears in both heading and body
  - Acceptance criteria: Returns structured JSON matching schema (Section 3.5). Precision >85%, recall >70% on test set. Definitions are plain-English, 2-3 sentences, no jargon. Completes in <3 seconds per chunk.
  - Verification: Test on 5 pages, manually review detected terms against expected terms. Score precision/recall.
  - Architecture: see §10.5 (page-analysis commands: detect-terms), §10.6 (scan-session aggregate tracks previously_defined)

- **D2.3:** DOM annotation — term underlining
  - Key scenarios: Detected terms are underlined in the page using `<mark class="cr-term">` wrappers. Only first occurrence per term is underlined. Terms inside `<code>`, `<pre>`, `<script>`, `<style>`, `<nav>`, `<footer>` are skipped.
  - Edge cases: Term spans an existing DOM boundary (e.g., term text split across `<span>` tags), term appears inside a link, page uses Shadow DOM
  - DOM annotation rules: Skip terms inside `<a>`, `<button>`, or already-emphasized elements (`<strong>`, `<em>`, `<mark>`). For terms spanning DOM boundaries, only mark if the complete term text exists within a single text node. Shadow DOM content is skipped in v1.
  - Acceptance criteria: Underlines appear without breaking page layout. Namespaced CSS (`cr-` prefix) prevents style conflicts. "Clear Annotations" removes all `<mark>` wrappers cleanly. Terms inside links/buttons are never annotated.
  - Verification: Visual inspection on 5 test pages. Verify no layout shifts. Verify clear/re-scan cycle works.
  - Architecture: see §10.7 (annotation feature: commands/annotate-terms, domain/AnnotationRules, infra/mappers)

- **D2.4:** End-to-end scan orchestration
  - Key scenarios: User clicks "Scan This Page" → Phase 1 fires → Phase 2 fires with domain context → DOM annotated → popup shows term count and domain. Total <5 seconds for ~2000 word article.
  - Edge cases: User clicks scan twice rapidly (debounce), user navigates away mid-scan (cancel in-flight requests)
  - Acceptance criteria: Full pipeline executes in correct order. Popup updates with term count and detected domain. Loading states visible throughout. <5 second end-to-end for average article.
  - Verification: Time full scan on 5 test pages. Verify popup state transitions. Test double-click and navigation-during-scan scenarios.
  - Architecture: see §10.6 (ScanSession state machine orchestrates transitions), §10.9 (message passing between service worker and content script)

### M3: Popover definitions with resource links
**Value delivered:** User hovers over or clicks an underlined term and sees a context-aware definition with validated resource links. The core reading experience is complete.

#### Deliverables
- **D3.1:** Popover component
  - Key scenarios: Hover (desktop, 300ms delay) or click/tap shows popover with term name, expansion, definition, "in this article" bridge, and resource links. Escape or click-outside dismisses. Popover repositions to stay in viewport.
  - Edge cases: Term near page edge (popover flips above/below), multiple terms close together (only one popover at a time), very long definition text
  - Acceptance criteria: Popover matches mockup (Section 3.3). Renders within 100ms of trigger. Positions correctly at all page edges. Only one popover visible at a time.
  - Verification: Visual inspection against mockup. Test at all four page edges. Test rapid hover across multiple terms.
  - Architecture: see §10.8 (popover feature: queries/get-term-definition, domain/PopoverContent)

- **D3.2:** Resource link validation
  - Key scenarios: AI-generated URLs are validated with HEAD requests (1s timeout per link). Valid links appear in popover. Dead links silently omitted. If all links fail, show fallback `Search for "[term]" →` link to Google search.
  - Edge cases: URL returns redirect (follow up to 3 redirects), URL returns 403 (treat as dead), all URLs timeout, CORS blocks HEAD request (treat as valid — show link optimistically)
  - Acceptance criteria: Validation runs async — definition renders immediately, links section shows spinner, links appear/disappear as validated. Dead links never shown to user. Fallback search link shown if all links fail. Total validation adds <1.5s to popover experience.
  - Verification: Test with known-good and known-bad URLs. Verify timing — definition should appear before link validation completes. Verify fallback search link on all-dead scenario.
  - Architecture: see §10.8 (popover feature: infra/external-clients/link-validator)

- **D3.3:** "Learn more" action
  - Key scenarios: User clicks "Learn more" → opens first validated resource link in new tab.
  - Acceptance criteria: Opens in new tab, does not navigate current page
  - Verification: Click test
  - Architecture: see §10.8 (popover feature entrypoint action)

### M4: Progressive scanning and scroll behavior
**Value delivered:** Long articles are fully supported. Terms appear seamlessly as the user scrolls, with no duplicate definitions.

#### Deliverables
- **D4.1:** Scroll-triggered chunk scanning
  - Key scenarios: User scrolls past initial buffer → next chunk (paragraph-boundary-aligned, ≤1500 tokens) sent for Phase 2 detection → new terms annotated in DOM seamlessly. 500ms debounce prevents API spam.
  - Edge cases: Rapid scrolling (debounce handles — only fires for latest scroll position, not queued), user scrolls to bottom instantly (scan chunks in reading order, skip already-visible chunks), user scrolls back up (no re-scan, existing annotations persist), in-flight request when user navigates away (cancel via AbortController)
  - Acceptance criteria: New terms appear within 3-4 seconds of scroll trigger. No duplicate annotations. No visible flicker or layout shift when new annotations added. `previously_defined` list (per-session, reset on page reload or "Clear Annotations") correctly prevents re-detection. Only one chunk request in-flight at a time.
  - Verification: Test on long article (5000+ words). Scroll slowly, then rapidly. Verify no duplicates. Verify annotations persist on scroll-back. Verify no API spam during rapid scroll (check network tab).
  - Architecture: see §10.6 (ScanSession manages chunk queue and previously_defined), §10.5 (page-analysis commands: detect-terms with progressive context)

- **D4.2:** Scan progress indicator
  - Key scenarios: Extension popup shows scan progress — "12 terms found (scanning...)" during progressive scan, "12 terms found" when complete. Extension badge shows term count.
  - Acceptance criteria: Count updates in real-time as chunks are scanned. Badge shows total term count. "Scanning..." indicator visible during active chunk processing.
  - Verification: Watch popup during progressive scroll on long article.
  - Architecture: see §10.6 (ScanSession termCount state), §10.1 (popup reads ScanSession via chrome.storage)

### M5: Error handling and polish
**Value delivered:** Extension handles all failure modes gracefully and the UI is complete. Ready for real-world testing.

#### Deliverables
- **D5.1:** Error states and graceful degradation
  - Key scenarios: API timeout → skip chunk. API quota exhausted → badge warning + user notification. Invalid API key → prompt re-entry. Network offline → clear message.
  - Acceptance criteria: No silent failures. Every error state has a user-visible message or recovery path. Extension never crashes or leaves page in broken state.
  - Verification: Simulate each failure mode. Verify messaging and recovery.
  - Architecture: see §10.6 (ScanSession ErrorScan state), §10.5 (page-analysis error handling in commands)

- **D5.2:** Extension popup — full feature set
  - Key scenarios: Popup shows domain, term count, term list (scrollable), "Clear Annotations" button, settings gear (links to API key setup). Terms in list are clickable → scrolls page to that term.
  - Acceptance criteria: Matches mockup (Section 3.4). All interactions responsive. Term list scrollable for pages with many terms.
  - Verification: Visual inspection. Click-through all interactions.
  - Architecture: see §10.1 (popup in shell layer, reads ScanSession)

- **D5.3:** Basic instrumentation and logging
  - Key scenarios: Extension logs scan events to `chrome.storage.local`: timestamp, domain classified, terms found count, API latency (Phase 1 + Phase 2), errors encountered, chunks scanned. Data stays local — never transmitted.
  - Acceptance criteria: Logs accessible via extension options/debug page. Includes per-scan breakdown: Phase 1 latency, Phase 2 latency per chunk, total terms, error count. Storage capped (rolling 100 scans) to avoid bloat.
  - Verification: Run 10 scans, inspect log data. Verify storage cap works. Verify no data leaves the extension.
  - Architecture: see §10.3 (platform/infra/logging)

### M6: Real-world beta testing (sideloaded)
**Value delivered:** Extension tested by real users on diverse pages, with feedback collected and critical issues resolved before any store submission.

#### Deliverables
- **D6.1:** Beta test suite — diverse page coverage
  - Key scenarios: Test across 5+ domains (tech docs, medical, legal, finance, science) and 5+ site types (blog, Wikipedia, news, Stack Overflow, academic paper). Test short pages (<500 words), long pages (5000+ words), and pages with heavy ads/nav.
  - Acceptance criteria: Extension produces useful results on >80% of test pages. No crashes. No layout breakage. Latency <5s on average pages.
  - Verification: Documented test log with pass/fail per page. Screenshots of annotations on each test page.

- **D6.2:** Beta tester feedback loop
  - Key scenarios: 5-10 sideloaded testers use extension for 2 weeks on their normal browsing. Collect structured feedback via shared form/spreadsheet: (1) page URL tested, (2) terms flagged as "already knew this" or "missed this term," (3) definition quality rating (helpful / confusing / wrong), (4) any crashes or layout issues.
  - Acceptance criteria: Feedback collected from ≥80% of testers. All critical issues resolved (crashes, broken pages, unusable definitions). Testers flag <15% of detected terms as "already knew this" (validates precision). Testers report <30% of expected terms as "missed" (validates recall).
  - Verification: Feedback summary with categorized issues and resolutions.

- **M6 exit gate:** Proceed to M7 when: (1) zero unresolved critical issues (crashes, layout breakage), (2) precision/recall within targets per tester feedback, (3) cost per scan validated within estimates. If targets not met, iterate and extend beta.

- **D6.3:** Performance and cost validation
  - Key scenarios: Measure actual API costs across beta usage. Validate latency targets. Identify any pages that cause excessive API calls or timeouts.
  - Acceptance criteria: Average cost per scan validated against $0.01-0.03 estimate. No single scan exceeds $0.10. P95 latency <8 seconds.
  - Verification: API usage logs aggregated from beta period.

### M7: Chrome Web Store deployment
**Value delivered:** Extension publicly available for install from the Chrome Web Store.

#### Deliverables
- **D7.1:** Privacy policy
  - Key scenarios: Clear, accurate privacy policy describing: what data is extracted from pages, that content is sent to Anthropic API for processing, that no data is stored beyond the request lifecycle, that API key is stored locally only.
  - Acceptance criteria: Hosted at a stable URL. Covers all Chrome Web Store requirements. Written in plain English. Reviewed for accuracy against actual data flows.
  - Verification: Legal/compliance review. Cross-reference against manifest permissions.

- **D7.2:** Store assets and listing
  - Key scenarios: Extension icons (16, 32, 48, 128px), Chrome Web Store screenshots (1280x800), promotional tiles, store description with feature list.
  - Acceptance criteria: All required assets meet Chrome Web Store dimension/format requirements. Description accurately represents functionality. No misleading claims.
  - Verification: Chrome Web Store developer dashboard validation passes.

- **D7.3:** Permissions audit
  - Key scenarios: Manifest requests only `activeTab` and `storage`. No broad host permissions (`<all_urls>`). Content Security Policy (CSP) compliant. No remote code execution.
  - Edge cases: Verify HEAD requests for link validation don't require additional permissions. Verify `activeTab` is sufficient for content extraction on all target sites.
  - Acceptance criteria: Manifest passes Chrome Web Store automated review. Permission justifications documented for each requested permission.
  - Verification: Run `chrome://extensions` developer validation. Test that all features work with minimal permissions only.
  - Architecture: see §10.2 (minimal permissions strategy)

- **D7.4:** Unlisted beta deployment
  - Key scenarios: Submit to Chrome Web Store as unlisted listing. Distribute install URL to expanded beta group (20-50 users). Collect feedback on real install/update flow.
  - Acceptance criteria: Passes Chrome Web Store review. Install flow works end-to-end from store URL. Auto-updates work when new version submitted.
  - Verification: 5+ successful installs from store URL. One update cycle tested.

- **D7.5:** Public listing
  - Key scenarios: Flip listing from unlisted → public. Extension discoverable via Chrome Web Store search.
  - Acceptance criteria: Extension appears in search results. Install count tracking works. No post-publication review issues.
  - Verification: Search for "ContextReader" in Chrome Web Store. Install from search result.

## 8. Parallelization

```yaml
tracks:
  - id: A
    name: Extension Infrastructure
    description: Chrome extension scaffold, popup UI, BYOK setup, instrumentation
    deliverables:
      - D1.1
      - D1.2
      - D1.4
      - D5.2
      - D5.3

  - id: B
    name: AI Pipeline
    description: Prompt design, domain classification, term detection, orchestration
    deliverables:
      - D2.0
      - D2.1
      - D2.2
      - D2.4

  - id: C
    name: DOM & UI Rendering
    description: Content extraction, annotations, popovers, progressive scanning
    deliverables:
      - D1.3a
      - D1.3b
      - D2.3
      - D3.1
      - D3.2
      - D3.3
      - D4.1
      - D4.2
      - D5.1

  - id: D
    name: Testing & Deployment
    description: Beta testing, store assets, privacy policy, store submission
    deliverables:
      - D6.1
      - D6.2
      - D6.3
      - D7.1
      - D7.2
      - D7.3
      - D7.4
      - D7.5
```

**Dependency map:**
```
Track A (Extension Infra)     Track B (AI Pipeline)      Track C (DOM & UI)
─────────────────────────     ────────────────────       ──────────────────
D1.1 Extension scaffold ─┐   D2.0 Prompt design ───┐   D1.3a Skeleton extraction
D1.2 BYOK setup          │   D2.1 Domain classify ─┤   D1.3b Viewport extraction
D1.4 Popup UI (basic)    │   D2.2 Term detection ──┤
                          │                         │
                          └──────────── D2.4 Orchestration (needs A + B + C)
                                                    │
                                         D2.3 DOM annotations
                                         D3.1 Popover component
                                         D3.2 Link validation
                                         D3.3 Learn more action
                                         D4.1 Scroll scanning
                                         D4.2 Progress indicator
                                                    │
D5.2 Popup full features                D5.1 Error handling
D5.3 Instrumentation                               │
                                                    │
                          ┌─────────────────────────┘
                          ▼
                Track D (Testing & Deployment)
                ──────────────────────────────
                D7.1 Privacy policy ──────────┐ (can start during M5,
                D7.2 Store assets ────────────┤  no code dependency)
                                              │
                D6.1 Beta test suite ─────────┤ (needs M1-M5 complete)
                D6.2 Beta tester feedback ────┤
                D6.3 Performance validation ──┤
                      ↓ M6 exit gate          │
                D7.3 Permissions audit ───────┤
                D7.4 Unlisted beta deploy ────┤
                D7.5 Public listing ──────────┘
```

**Key dependencies:**
- **D2.0** (prompt design + seed corpus) should start first in Track B — D2.1 and D2.2 build on validated prompts
- **D2.4** (orchestration) is where Tracks A, B, and C converge
- **D7.1** (privacy policy) and **D7.2** (store assets) can start during M5 — no code dependency
- **M6 exit gate** must pass before D7.3-D7.5 proceed (zero critical issues, precision/recall validated, cost confirmed)
- **D7.4** (unlisted beta) requires M6 gate passed + store assets ready
- **D7.5** (public listing) requires successful unlisted beta period

## 9. Deployment Strategy

### Deployment phases:

```
┌─────────────────────────────────────────────────────────────────┐
│  Phase 1: DEVELOPMENT (M1-M5)                                   │
│  ─────────────────────────────────────────────────────────────  │
│  Distribution: Chrome Developer Mode (sideloaded, unpacked)     │
│  Audience: Developer(s) only                                     │
│  Store involvement: None                                         │
│  Iteration speed: Instant (reload extension)                     │
├─────────────────────────────────────────────────────────────────┤
│  Phase 2: CLOSED BETA (M6)                                      │
│  ─────────────────────────────────────────────────────────────  │
│  Distribution: Sideloaded .zip shared with beta testers          │
│  Audience: 5-10 trusted testers                                  │
│  Store involvement: None                                         │
│  Purpose: Real-world validation on diverse pages and domains     │
│  Duration: ~2 weeks                                              │
├─────────────────────────────────────────────────────────────────┤
│  Phase 3: UNLISTED STORE BETA (D7.4)                            │
│  ─────────────────────────────────────────────────────────────  │
│  Distribution: Chrome Web Store (unlisted — direct URL only)     │
│  Audience: 20-50 expanded beta group                             │
│  Store involvement: Full review (expect 2-5 business days)       │
│  Purpose: Validate real install/update flow, catch store issues   │
│  Duration: ~1-2 weeks                                            │
├─────────────────────────────────────────────────────────────────┤
│  Phase 4: PUBLIC LAUNCH (D7.5)                                   │
│  ─────────────────────────────────────────────────────────────  │
│  Distribution: Chrome Web Store (public, searchable)             │
│  Audience: Anyone                                                │
│  Store involvement: Flip unlisted → public (no re-review)        │
│  Update cycle: Submit update → 24-48h review → auto-push         │
└─────────────────────────────────────────────────────────────────┘
```

### Store submission requirements checklist:
- [ ] Privacy policy hosted at stable URL
- [ ] Manifest V3 with minimal permissions (`activeTab`, `storage` only)
- [ ] Permission justifications for each requested permission
- [ ] No remote code execution (all JS bundled locally)
- [ ] All API calls over HTTPS
- [ ] Store assets: icons (16/32/48/128px), screenshots (1280x800), description
- [ ] CSP compliant
- [ ] $5 Chrome Web Store developer registration fee paid

### v2 multi-browser expansion (future):
| Priority | Browser | Effort | Why |
|----------|---------|--------|-----|
| 1st | Firefox | Low — MV3 compatible, free, fast automated review | Second-largest market share, developer-friendly |
| 2nd | Edge | Low — Chromium-based, near-zero porting, free | Enterprise users, growing market share |
| 3rd | Safari | High — requires $99/year, Mac + Xcode, App Store review | Smallest extension ecosystem, highest friction |

---

## 10. Architecture

### 10.1 Visual Overview

#### Project Structure

```
context-reader/
├── manifest.json
├── src/
│   ├── shell/                              ← Extension wiring (SoC-001 Q1)
│   │   ├── service-worker.ts               ← MV3 background worker: orchestrates API calls
│   │   ├── content-script.ts               ← Injected into pages: wires annotation + popover
│   │   └── popup/                          ← Extension popup UI (thin shell)
│   │       ├── popup.html
│   │       ├── popup.ts
│   │       └── popup.css
│   │
│   ├── features/                           ← Verticals (SoC-001 Q5/Q6)
│   │   ├── page-analysis/                  ← Extract, classify, detect terms
│   │   │   ├── commands/
│   │   │   │   ├── classify-domain.ts      ← Phase 1: skeleton → Claude API → DomainClassification
│   │   │   │   └── detect-terms.ts         ← Phase 2: chunk + context → Claude API → TermDetectionResult
│   │   │   └── domain/
│   │   │       ├── domain-classification.ts ← DomainClassification value object
│   │   │       ├── term-detection-result.ts ← TermDetectionResult, DetectedTerm types
│   │   │       └── prompt-templates.ts      ← Prompt schemas for Phase 1 and Phase 2
│   │   │
│   │   ├── annotation/                     ← DOM underlining + clearing
│   │   │   ├── commands/
│   │   │   │   ├── annotate-terms.ts       ← Walk DOM, wrap terms in <mark>
│   │   │   │   └── clear-annotations.ts    ← Remove all <mark> wrappers
│   │   │   ├── domain/
│   │   │   │   └── annotation-rules.ts     ← Skip zones, single-text-node rule, first-occurrence
│   │   │   └── infra/
│   │   │       └── mappers/
│   │   │           └── term-to-mark.ts     ← DetectedTerm → DOM <mark> element
│   │   │
│   │   └── popover/                        ← Definition display + resource links
│   │       ├── queries/
│   │       │   └── get-term-definition.ts  ← Read term data from ScanSession → PopoverContent
│   │       ├── domain/
│   │       │   ├── popover-content.ts      ← PopoverContent value object
│   │       │   └── resource-link.ts        ← ResourceLink: url, title, validation status
│   │       └── infra/
│   │           └── external-clients/
│   │               └── link-validator.ts   ← HEAD request validation (1s timeout)
│   │
│   └── platform/                           ← Horizontals (SoC-001 Q7)
│       ├── domain/
│       │   ├── content-extraction/
│       │   │   ├── extraction-rules.ts     ← Skip zones, chunk boundaries, token cap (pure logic)
│       │   │   └── page-content.ts         ← PageSkeleton, ContentChunk value objects
│       │   └── scan-session/
│       │       ├── scan-session.ts         ← ScanSession aggregate: state machine + invariants
│       │       └── scan-states.ts          ← Typed union: Idle | Classifying | Scanning | Complete | Error
│       └── infra/
│           ├── external-clients/
│           │   └── anthropic/
│           │       └── claude-client.ts    ← Generic Claude API wrapper (SoC-011)
│           ├── content-extraction/
│           │   └── dom-extractor.ts        ← DOM traversal implementation (I/O)
│           ├── config/
│           │   └── api-key-storage.ts      ← chrome.storage.local read/write for API key
│           └── logging/
│               └── scan-logger.ts          ← Local instrumentation (D5.3)
│
├── styles/
│   └── content.css                         ← Namespaced cr-* styles for annotations + popover
├── assets/
│   ├── icons/                              ← 16, 32, 48, 128px extension icons
│   └── popup/                              ← Popup-specific assets
└── tests/
    ├── features/
    │   ├── page-analysis/
    │   ├── annotation/
    │   └── popover/
    └── platform/
        ├── domain/
        └── infra/
```

#### Chrome Extension Communication Model

```
┌─────────────────────────────────────────────────────────────────────┐
│                        BROWSER                                       │
│                                                                      │
│  ┌───────────────────────┐                                          │
│  │    Popup (shell/)      │                                          │
│  │                        │   chrome.storage.local                   │
│  │  Reads ScanSession ◄──┼──────────────────────┐                   │
│  │  Dispatches "scan" ───┼───┐                   │                   │
│  └───────────────────────┘   │                   │                   │
│                               │ chrome.runtime    │                   │
│                               │  .sendMessage     │                   │
│                               ▼                   │                   │
│  ┌───────────────────────────────────────────┐   │                   │
│  │    Service Worker (shell/)                 │   │                   │
│  │                                            │   │                   │
│  │  page-analysis commands execute here       │   │                   │
│  │  ├── classify-domain (Phase 1 API call)    │   │                   │
│  │  └── detect-terms (Phase 2 API call)       │   │                   │
│  │                                            │   │                   │
│  │  Writes ScanSession ─────────────────────►─┤   │                   │
│  │  Sends results to content script ──────┐   │   │                   │
│  └────────────────────────────────────────┼───┘   │                   │
│                                           │       │                   │
│                          chrome.tabs      │       │                   │
│                           .sendMessage    │       │                   │
│                                           ▼       │                   │
│  ┌─────────────────────────────────────────────┐  │   ┌────────────┐│
│  │    Content Script (shell/)                   │  │   │ Web Page   ││
│  │                                              │  │   │            ││
│  │  annotation feature runs here                │  │   │  DOM with  ││
│  │  ├── annotate-terms (wraps <mark> elements) ─┼──┼──►│  <mark>    ││
│  │  └── clear-annotations (removes <mark>)      │  │   │  elements  ││
│  │                                              │  │   │            ││
│  │  popover feature runs here                   │  │   │  Popover   ││
│  │  ├── get-term-definition (reads term data)   │  │   │  overlays  ││
│  │  └── link-validator (HEAD requests)          │  │   │            ││
│  │                                              │  │   └────────────┘│
│  │  content-extraction runs here                │  │                  │
│  │  └── dom-extractor (reads page DOM)          │  │                  │
│  │                                              │  │                  │
│  │  Reads ScanSession ◄────────────────────────┼──┘                  │
│  └──────────────────────────────────────────────┘                    │
└─────────────────────────────────────────────────────────────────────┘
```

**Why this split:**
- **Service worker** handles API calls because content scripts face CORS restrictions — they can't call the Anthropic API directly. The service worker has unrestricted network access.
- **Content script** handles DOM because the service worker has no DOM access in MV3.
- **ScanSession in chrome.storage.local** because all three contexts (popup, service worker, content script) need to read/write scan state, and they can't share memory.
- **Message passing** (chrome.runtime.sendMessage / chrome.tabs.sendMessage) coordinates between contexts: popup tells service worker to start a scan, service worker tells content script to annotate terms.

### 10.2 Manifest V3 Permissions Strategy

```json
{
  "manifest_version": 3,
  "permissions": ["activeTab", "storage"],
  "host_permissions": []
}
```

**Why minimal:**
- `activeTab` — grants temporary access to the current tab ONLY when user clicks the extension icon. No persistent access. Chrome Web Store reviews this favorably vs. broad `<all_urls>`.
- `storage` — needed for API key persistence and ScanSession state in chrome.storage.local.
- **No `host_permissions`** — the service worker makes API calls to Anthropic using `fetch()` which doesn't require host permissions. HEAD requests for link validation run from the content script (same-origin policy applies, but most doc sites allow HEAD).
- **No remote code execution** — all JavaScript bundled locally. API calls fetch data only.

**Store review impact:** This is the minimal permission set. Broader permissions would trigger extra scrutiny, slower reviews, and potential rejection. This combination is clean for approval.

**Flexibility: Firm** — adding permissions later requires a new review cycle and users must re-approve. Get this right from the start.

### 10.3 Platform Infrastructure Decisions

**API key storage (platform/infra/config/):**
- Uses `chrome.storage.local` — encrypted at rest by Chrome, never synced to Google account
- Key validation: on save, make a lightweight API call to verify the key works before storing
- Domain contract in platform/domain/: `ApiKeyStore` interface. Infra implements it.

**Claude API client (platform/infra/external-clients/anthropic/):**
- Generic wrapper around Anthropic SDK. Handles: API key injection, structured JSON response parsing, timeout (10s), error classification (rate limit vs. auth failure vs. network)
- SoC-011 test: "Would the Anthropic team recognize this code?" Yes → platform/infra.
- Does NOT contain prompt templates or domain-specific interpretation — those live in features/page-analysis/domain/

**Logging (platform/infra/logging/):**
- Writes to chrome.storage.local. Rolling 100-entry cap.
- Logs: timestamp, scan phase, latency, term count, errors.
- Read-only access from popup for debug view.

**Flexibility: Flexible** — infra internals can change without affecting features. The contracts (interfaces) are firm; implementations can iterate.

### 10.4 Content Extraction — Domain/Infra Split

**Why split:** The *rules* about what to extract are ContextReader's business logic. The *DOM walking* that implements those rules is I/O.

**platform/domain/content-extraction/:**
- `ExtractionRules` — pure logic: skip zones (`<code>`, `<pre>`, `<nav>`, `<footer>`, `<script>`, `<style>`), paragraph boundary detection, 1500-token chunk cap, 500-token skeleton cap
- `PageSkeleton` value object — title, headings[], introText, metaDescription, url
- `ContentChunk` value object — text, paragraphIndex, estimatedTokens

**platform/infra/content-extraction/:**
- `DomExtractor` — walks the actual DOM tree, applies ExtractionRules, returns PageSkeleton or ContentChunk[]
- This is the only code that touches `document.*` APIs

**SoC-004 compliance:** Domain never does I/O. ExtractionRules is pure logic testable without a browser. DomExtractor is the infra implementation.

**Flexibility: Firm** for the split. **Flexible** for the specific rules and DOM traversal implementation.

### 10.5 Feature: page-analysis

**Responsibility:** Orchestrate the two-phase AI pipeline — classify domain, detect terms.

**commands/classify-domain.ts:**
- Input: PageSkeleton (from content-extraction)
- Calls Claude API via platform/infra anthropic client with Phase 1 prompt
- Output: DomainClassification value object → stored in ScanSession
- Error: falls back to `{ domain: "general", audienceLevel: "general" }`

**commands/detect-terms.ts:**
- Input: ContentChunk + DomainClassification + previously_defined list (from ScanSession)
- Calls Claude API with Phase 2 prompt
- Output: TermDetectionResult (list of DetectedTerm) → updates ScanSession
- Error: skip chunk, ScanSession records skipped chunk for retry

**domain/prompt-templates.ts:**
- Phase 1 and Phase 2 prompt templates with structured output schemas
- No I/O — pure string construction and schema definitions

**Why this is a feature, not platform:** These commands are specific to ContextReader's page analysis workflow. A different extension wouldn't reuse them. SoC-001 Q5: "Does another feature need this?" No.

**Flexibility: Firm** for the feature boundary. **Flexible** for prompt templates and API call details.

### 10.6 ScanSession — Aggregate with State Machine

**Why an aggregate:** The PRD describes explicit state transitions with invariants:
- Can't detect terms without domain classification first
- Can't add duplicate terms to previously_defined
- Can't start a new scan while one is in progress
- Must track which chunks have been scanned to avoid duplicates

**Typed states (tactical-DDD principle 6 — make the implicit explicit):**

```typescript
type ScanSession =
  | IdleScan                    // No scan initiated
  | ClassifyingScan             // Phase 1 in progress
  | ScanningScan                // Phase 2 in progress (progressive)
  | CompleteScan                // All visible content scanned
  | ErrorScan                   // Recoverable error state

interface IdleScan {
  kind: 'idle'
}

interface ClassifyingScan {
  kind: 'classifying'
  pageUrl: string
}

interface ScanningScan {
  kind: 'scanning'
  pageUrl: string
  domainContext: DomainClassification    // guaranteed — came from Phase 1
  definedTerms: DetectedTerm[]           // all terms found so far
  previouslyDefined: string[]            // term texts, for dedup
  scannedChunkIds: string[]              // which chunks are done
  pendingChunkId: string | null          // in-flight request
  termCount: number
}

interface CompleteScan {
  kind: 'complete'
  pageUrl: string
  domainContext: DomainClassification
  definedTerms: DetectedTerm[]
  termCount: number
}

interface ErrorScan {
  kind: 'error'
  pageUrl: string
  errorType: 'auth' | 'quota' | 'network' | 'timeout'
  message: string
  recoverable: boolean
}
```

**Invariants enforced by the aggregate:**
1. `ClassifyingScan` → `ScanningScan` only when classification succeeds (domainContext guaranteed)
2. `previouslyDefined` never contains duplicates
3. Only one `pendingChunkId` at a time (prevents parallel API spam)
4. `ScanningScan` → `CompleteScan` when no more chunks to scan
5. Any state → `ErrorScan` on failure, with recovery path back to previous state

**Stored in chrome.storage.local** — serialized as JSON, accessible from all extension contexts.

**Flexibility: Firm** for the state machine and invariants. **Flexible** for specific field names and serialization.

### 10.7 Feature: annotation

**Responsibility:** Translate detected terms into visible DOM annotations.

**commands/annotate-terms.ts:**
- Input: DetectedTerm[] (from ScanSession)
- Reads AnnotationRules from domain, delegates to term-to-mark mapper
- Walks text nodes in the DOM, wraps matching terms in `<mark class="cr-term">`
- Only first occurrence per term

**commands/clear-annotations.ts:**
- Removes all `<mark class="cr-term">` elements, unwrapping their text content
- Resets ScanSession to Idle

**domain/annotation-rules.ts:**
- Pure logic: skip zones, skip inside `<a>`/`<button>`/`<strong>`/`<em>`/`<mark>`, single-text-node requirement, first-occurrence-only rule

**infra/mappers/term-to-mark.ts:**
- Creates the actual `<mark>` DOM element with `data-term-id`, `class="cr-term"`, event listeners for hover/click

**Why separate from page-analysis:** page-analysis deals with AI and text. annotation deals with DOM. They change for completely different reasons (SoC-014).

**Flexibility: Firm** for the feature boundary. **Flexible** for DOM implementation details.

### 10.8 Feature: popover

**Responsibility:** Display term definitions when user interacts with an annotated term.

**queries/get-term-definition.ts:**
- Input: termId
- Reads from ScanSession.definedTerms → returns PopoverContent
- Pure read operation, no mutation (SoC-008)

**domain/popover-content.ts:**
- Value object: term, expansion, definition, bridgeSentence, resources[], validationStatus

**domain/resource-link.ts:**
- Value object: url, title, validationStatus (pending | valid | dead)

**infra/external-clients/link-validator.ts:**
- Fires HEAD request (1s timeout), updates ResourceLink validation status
- CORS fallback: if HEAD blocked, treat as valid (show optimistically)
- All links dead: generate Google search fallback URL

**Why a separate feature from annotation:** Popover is a read-only UI concern. It has its own rendering, positioning, event handling, and link validation infrastructure. It changes independently from how terms are underlined (SoC-010, SoC-014).

**Flexibility: Firm** for the feature boundary. **Flexible** for popover UI implementation.

### 10.9 Message Passing Protocol

Three messages define the communication between extension contexts:

| Message | From | To | Payload | When |
|---------|------|----|---------|----|
| `START_SCAN` | Popup | Service Worker | `{ pageUrl }` | User clicks "Scan This Page" |
| `SCAN_UPDATE` | Service Worker | Content Script | `{ terms: DetectedTerm[], phase: string }` | After each API call completes |
| `CLEAR_SCAN` | Popup | Content Script | `{}` | User clicks "Clear Annotations" |

**Why these three:** Minimal surface area. Popup initiates, service worker processes, content script renders. ScanSession in chrome.storage is the shared state — messages are only for "something happened, go read the latest state."

**Flexibility: Flexible** — message format can evolve. The pattern (command → event → render) is firm.

### 10.10 Build and Bundle Strategy

**Bundler:** esbuild or webpack — bundles TypeScript into three separate output files:
- `dist/service-worker.js` — background script
- `dist/content-script.js` — injected into pages
- `dist/popup/popup.js` — popup UI

**Why separate bundles:** Chrome MV3 requires distinct scripts for each execution context. They can't share a single bundle. Tree-shaking ensures each bundle only includes what it needs.

**No remote code:** All JS bundled locally in the extension package. This is a Chrome Web Store hard requirement — violating it means instant rejection.

**Flexibility: Flexible** — bundler choice can change. Separate output files are firm (MV3 requirement).

### 10.11 Architecture Decision Summary

| § | Decision | Rationale | Flexibility |
|---|----------|-----------|-------------|
| 10.1 | Three features: page-analysis, annotation, popover | Change for different reasons (SoC-010, SoC-014) | Firm |
| 10.1 | Two platform horizontals: content-extraction, scan-session | Shared across features (SoC-003) | Firm |
| 10.1 | Shell: service-worker, content-script, popup | MV3 architecture requires three execution contexts | Firm |
| 10.2 | Permissions: activeTab + storage only | Minimal permissions = faster store approval, no re-review risk | Firm |
| 10.3 | Claude client in platform/infra/external-clients | Generic API wrapper, not domain-specific (SoC-011) | Firm |
| 10.4 | Content extraction split: domain rules + infra DOM | Domain never does I/O (SoC-004) | Firm |
| 10.5 | Prompt templates in page-analysis/domain | Feature-specific, not shared (SoC-001 Q5) | Flexible |
| 10.6 | ScanSession as typed state machine aggregate | Invariants must be centrally enforced (tactical-DDD #7) | Firm |
| 10.7 | Annotation rules in domain, DOM mutation in commands + infra | Business rules vs. I/O separation (SoC-004) | Firm |
| 10.8 | Popover as read-only feature with own link validation | Separate from annotation — different concerns (SoC-014) | Firm |
| 10.9 | Three messages: START_SCAN, SCAN_UPDATE, CLEAR_SCAN | Minimal coordination surface | Flexible |
| 10.10 | Separate bundles per context, no remote code | MV3 hard requirement, store compliance | Firm |

### External Dependencies

| Dependency | Location | Purpose | Status |
|-----------|----------|---------|--------|
| `@anthropic-ai/sdk` | platform/infra/external-clients/anthropic/ | Claude API calls | NEW |
| Chrome Extension APIs | shell/, platform/infra/ | Storage, messaging, tabs, activeTab | NEW (built-in) |
| esbuild or webpack | build config | Bundle TypeScript → JS for three contexts | NEW |
| TypeScript | project-wide | Type safety, domain modeling | NEW |

---

*PRD Status: Approved — 7 milestones, 26 deliverables, 4 parallel tracks. Architecture defined in §10.*
