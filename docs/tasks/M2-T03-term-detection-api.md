# M2-T03: Implement Phase 2 term detection command calling Claude API

## Deliverable: Service worker sends a content chunk + domain context to Claude API and returns detected terms with definitions, expansions, bridge sentences, and resource URLs

### Context
PRD deliverable D2.2. Architecture §10.5 (page-analysis commands: detect-terms), §10.6 (ScanSession tracks previously_defined).
PRD: `docs/project/prd-context-reader.md` — Section 3.5 Call 2 schema, Section 3.2 term detection rules.

Phase 2 of the pipeline. Takes a ContentChunk + DomainClassification from Phase 1 + previously_defined list from ScanSession, sends to Claude API with Phase 2 prompt. Returns TermDetectionResult with array of DetectedTerm objects.

### Key Decisions and Principles
- **Command in features/page-analysis/commands/** — orchestrates: read chunk + context → call API → return terms (SoC-005)
- **DetectedTerm value object** — `{ term, expansion, definition, inContext, resources[], locations[] }` (tactical-DDD #8)
- **previously_defined passed in** — prevents duplicate detection across chunks. Comes from ScanSession.
- **Prompt template from domain/** — prompt-templates.ts contains Phase 2 prompt (from M2-T01)
- **<3 second target per chunk** — 1500 token input cap helps keep this fast

### Delivers
Service worker receives content chunk + domain context → calls Claude API → returns TermDetectionResult. ScanSession updated with new terms added to previouslyDefined list.

### Acceptance Criteria
- Given a tech article chunk with domain context "networking" When detect-terms runs Then returns DetectedTerm[] with technical terms, each having term, definition, inContext, and resources
- Given previously_defined contains ["gRPC"] When detect-terms runs on a chunk containing "gRPC" Then gRPC is NOT in the returned terms
- Given a chunk with no unfamiliar terms (e.g., simple English paragraph) When detect-terms runs Then returns empty terms array (not error)
- Given a chunk with common English word used technically (e.g., "buffer" in networking) When detect-terms runs Then "buffer" IS detected with networking-specific definition
- Given API returns invalid JSON When detect-terms runs Then returns empty TermDetectionResult (skip chunk, don't crash)
- Given valid response When inspecting each term's definition Then definition contains no jargon — plain English only
- Given valid response When inspecting each term's inContext Then it references the specific content of the input chunk
- Given valid response When checking timing Then completes in <3 seconds per chunk

### Dependencies
- M1-T04 (Claude API client)
- M1-T06 (Viewport chunk extraction — provides input)
- M2-T01 (Prompt templates)
- M2-T02 (Domain classification — provides domain context)

### Related Code
- `src/features/page-analysis/commands/detect-terms.ts` — NEW
- `src/features/page-analysis/domain/term-detection-result.ts` — NEW: DetectedTerm, TermDetectionResult types
- `src/features/page-analysis/domain/prompt-templates.ts` — add Phase 2 prompt
- `src/platform/infra/external-clients/anthropic/claude-client.ts` — extend with detectTerms() method

### Verification
```
1. Trigger scan on tech blog → check service worker console → terms detected with definitions
2. Trigger two chunk scans → second chunk doesn't repeat terms from first (previously_defined works)
3. Test on simple English page → empty terms array, no errors
4. Review 5 definitions → all plain English, no jargon
5. Review 5 bridge sentences → all reference the specific article content
6. Measure timing: <3s per chunk
```
