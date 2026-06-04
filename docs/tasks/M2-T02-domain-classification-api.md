# M2-T02: Implement Phase 1 domain classification command calling Claude API

## Deliverable: Service worker sends page skeleton to Claude API and returns a DomainClassification with domain, audience level, and key themes

### Context
PRD deliverable D2.1. Architecture §10.5 (page-analysis commands: classify-domain), §10.3 (anthropic client).
PRD: `docs/project/prd-context-reader.md` — Section 3.5 Call 1 schema.

Phase 1 of the two-phase pipeline. Takes the PageSkeleton from content extraction, sends it to Claude API with the Phase 1 prompt, parses the structured JSON response into a DomainClassification value object. On failure, falls back to `{ domain: "general", audienceLevel: "general" }`.

### Key Decisions and Principles
- **Command in features/page-analysis/commands/** — orchestrates: read skeleton → call API → return classification (SoC-005)
- **DomainClassification value object** in features/page-analysis/domain/ — `{ domain, audienceLevel, keyThemes }` (tactical-DDD #8)
- **Uses claude-client from platform/infra** — does NOT import Anthropic SDK directly (SoC-011)
- **Prompt template from domain/** — prompt-templates.ts contains the Phase 1 prompt (from M2-T01)
- **Graceful fallback** — API failure → return general classification, don't block Phase 2
- **<2 second target** — small payload (~500 tokens), should be fast

### Delivers
Service worker receives page skeleton → calls Claude API → returns DomainClassification. On error, returns fallback. ScanSession transitions from Idle → Classifying → (result ready for Phase 2).

### Acceptance Criteria
- Given a valid page skeleton and API key When classify-domain runs Then returns DomainClassification with domain string, audienceLevel string, and keyThemes array
- Given a tech blog skeleton When classify-domain runs Then domain contains "technology" or specific tech domain (e.g., "networking", "web development")
- Given a medical article skeleton When classify-domain runs Then domain contains "medical" or "health"
- Given API returns invalid JSON When classify-domain runs Then falls back to `{ domain: "general", audienceLevel: "general", keyThemes: [] }`
- Given API key is invalid (401) When classify-domain runs Then throws AuthError (not fallback — this is a setup issue)
- Given network timeout (>10s) When classify-domain runs Then falls back to general classification
- Given valid response When checking timing Then completes in <2 seconds on typical page

### Dependencies
- M1-T04 (Claude API client exists in platform/infra)
- M1-T05 (Page skeleton extraction — provides input)
- M2-T01 (Prompt templates designed and tested)

### Related Code
- `src/features/page-analysis/commands/classify-domain.ts` — NEW
- `src/features/page-analysis/domain/domain-classification.ts` — NEW: value object
- `src/features/page-analysis/domain/prompt-templates.ts` — NEW: Phase 1 prompt (from M2-T01 output)
- `src/platform/infra/external-clients/anthropic/claude-client.ts` — extend with classifyPage() method

### Verification
```
1. Trigger scan on tech blog → check service worker console → DomainClassification logged with tech domain
2. Trigger scan on medical article → classification reflects medical domain
3. Simulate API error (disconnect network) → fallback classification returned
4. Measure timing: <2s on average page
5. Verify classify-domain.ts is in features/page-analysis/commands/ (not platform/)
```
