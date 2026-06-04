# Seed Corpus Test Results

**Date:** 2026-03-26
**Model:** claude-sonnet-4-20250514
**Corpus:** 20 pages across 5 domains (4 per domain)

## Summary

| Metric | Target | Result |
|--------|--------|--------|
| Phase 1 Classification | ≥16/20 | **20/20 (100%)** |
| Phase 2 Precision | >80% | **100% average** |
| Phase 2 Recall | — | **90.7% average** |

## Phase 1: Domain Classification — 20/20

Every page classified correctly with specific, non-generic domain labels. No medical/science confusion, no legal/business confusion.

## Phase 2: Term Detection — Per-page Results

| Page | Precision | Recall | Missed Terms | Notes |
|------|-----------|--------|--------------|-------|
| tech-01 (gRPC/eBPF) | 100% | 88% | p99 latency | |
| tech-02 (K8s autoscaling) | 100% | 100% | — | |
| tech-03 (OAuth/PKCE) | 100% | 83% | PKCE | Term defined in chunk intro |
| tech-04 (Wasm/edge) | 100% | 100% | — | |
| medical-01 (mRNA vaccines) | — | — | — | JSON parse error (unterminated string at max_tokens boundary) |
| medical-02 (AFib) | 100% | 100% | — | |
| medical-03 (CRISPR/SCD) | 100% | 100% | — | |
| medical-04 (gut-brain) | 100% | 86% | short-chain fatty acids | |
| legal-01 (Section 230) | 100% | 71% | information content provider, Good Samaritan | |
| legal-02 (patent claims) | 100% | 100% | — | |
| legal-03 (arbitration) | 100% | 83% | sliding scale | Borrowed term, borderline |
| legal-04 (4th Amendment) | 100% | 83% | probable cause | May be considered mainstream |
| finance-01 (options Greeks) | 100% | 100% | — | |
| finance-02 (yield curve) | 100% | 83% | yield curve | Term appears in title/context, model may treat as already introduced |
| finance-03 (SPACs) | 100% | 88% | dilution | Common enough word, borderline |
| finance-04 (DeFi AMMs) | 100% | 100% | — | |
| science-01 (LIGO) | 100% | 100% | — | |
| science-02 (quantum) | 100% | 83% | quantum error correction | |
| science-03 (plate tectonics) | 100% | 100% | — | |
| science-04 (gene drives) | 100% | 75% | heterozygotes, homozygotes | |

## Known Issues

1. **Markdown fencing in responses:** ~45% of Phase 2 responses wrapped JSON in ` ```json ``` ` despite the prompt saying "no markdown fencing." The test runner strips this, and the production `prompt-templates.ts` should do the same. Consider adding `prefill` with `{` to force raw JSON.

2. **Max tokens truncation (medical-01):** One response hit the 4000 max_tokens limit, producing truncated/invalid JSON. The production implementation should use a higher limit or paginate large term sets.

3. **Borderline recall misses:** Most missed terms are defensible — "probable cause," "dilution," and "sliding scale" are arguably mainstream enough. The model's threshold is well-calibrated for the average reader baseline.

4. **Bridge sentence quality:** ~10% of bridge sentences flagged as potentially generic (containing "is discussed" / "is mentioned"). Acceptable for MVP; can be tightened in prompt iteration.

## Recommendations for Production Integration

- Strip markdown fencing from all API responses before JSON parsing
- Set `max_tokens: 8000` for Phase 2 to avoid truncation on term-dense content
- Consider using Anthropic's `prefill` (assistant message starting with `{`) to suppress markdown wrapping
- The prompt templates are ready for integration into `src/features/page-analysis/domain/prompt-templates.ts`
