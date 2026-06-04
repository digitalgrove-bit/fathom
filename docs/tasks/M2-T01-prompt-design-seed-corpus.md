# M2-T01: Design Phase 1 and Phase 2 prompts with seed test corpus

## Deliverable: Tested prompt templates for domain classification (Phase 1) and term detection (Phase 2), plus a 20-page seed corpus with manually tagged expected terms

### Context
PRD deliverable D2.0. Architecture §10.5 (page-analysis domain: prompt templates).
PRD: `docs/project/prd-context-reader.md` — Section 3.5 for API schema, Section 3.2 for term detection rules.

This task has NO code dependency — it's pure prompt engineering and corpus building. Output is markdown/JSON files that will be integrated into the codebase in later tasks. Start this immediately while extension scaffold is being built.

### Key Decisions and Principles
- **Structured JSON output** — both prompts must return valid JSON matching the schemas in PRD §3.5
- **Phase 1 prompt** — input: page skeleton (~500 tokens). Output: domain, audience_level, key_themes
- **Phase 2 prompt** — input: content chunk + domain context + previously_defined list. Output: array of detected terms with definition, expansion, bridge sentence, resource URLs
- **"Average reader" baseline** — non-specialist adult with general tech literacy. Prompt must encode this calibration (PRD §3.2)
- **Definitions must be jargon-free** — the definition of a technical term must not use other technical terms
- **"In this article" bridge** — every term definition must include a sentence connecting it to how the term is used on THIS page
- **Seed corpus: 20 pages across 5 domains** — tech, medical, legal, finance, science. 4 pages per domain. For each page, manually tag: expected terms, expected domain classification, expected audience level

### Delivers
Two prompt template files (Phase 1 + Phase 2) and a seed corpus directory with 20 test pages and their expected outputs. Prompts achieve >80% precision on the seed corpus when tested via Claude API directly (not through the extension).

### Acceptance Criteria
- Given Phase 1 prompt and a tech blog skeleton When sent to Claude API Then returns valid JSON with domain, audience_level, key_themes
- Given Phase 1 prompt and a medical article skeleton When sent to Claude API Then correctly classifies as medical domain (not "science" or "biology")
- Given Phase 2 prompt with tech domain context and a code-heavy paragraph When sent to Claude API Then identifies technical terms but NOT common English words
- Given Phase 2 prompt with "previously_defined": ["gRPC"] When sent to Claude API Then gRPC is NOT in the returned terms list
- Given Phase 2 prompt When inspecting any returned definition Then definition uses no jargon — readable by average adult
- Given Phase 2 prompt When inspecting any returned term Then "in_context" field contains a sentence specific to the input text (not generic)
- Given the full seed corpus (20 pages) When running both prompts Then Phase 1 classifies correctly on ≥16/20 pages AND Phase 2 achieves >80% precision on term detection
- Given seed corpus When inspecting structure Then each page has: source URL, extracted skeleton, extracted chunks, expected domain, expected terms with definitions

### Dependencies
- None — this can start immediately, no code required

### Related Code
- Output files go in: `docs/prompts/phase1-classify.md`, `docs/prompts/phase2-detect.md`
- Seed corpus goes in: `docs/seed-corpus/` with one directory per domain
- Later integrated into: `src/features/page-analysis/domain/prompt-templates.ts`

### Verification
```
1. Copy Phase 1 prompt + a test page skeleton → paste into Claude API console → valid JSON returned
2. Copy Phase 2 prompt + domain context + test chunk → paste into Claude API console → terms detected
3. Run both prompts against all 20 seed corpus pages → tally precision/recall
4. Review 10 random definitions → confirm no jargon, confirm bridge sentence is page-specific
5. Precision >80% across corpus before considering this task complete
```
