/**
 * Prompt templates for Phase 1 (domain classification) and Phase 2 (term detection).
 * Pure string construction — no I/O.
 */

import type { PageSkeleton } from '../../../platform/domain/content-extraction/page-content.js';
import type { DomainClassification } from '../../../platform/domain/scan-session/scan-states.js';

export function buildClassifyPrompt(skeleton: PageSkeleton): string {
  return `You are a domain classification system for a browser extension that helps readers understand technical content. Your job is to analyze a page skeleton and determine what domain the content belongs to, who it's written for, and what key themes it covers.

Analyze the following page skeleton and return a JSON classification.

<page_skeleton>
Title: ${skeleton.title}
URL: ${skeleton.url}
Headings: ${skeleton.headings.join(', ')}
Intro paragraphs: ${skeleton.introText}
Meta description: ${skeleton.metaDescription}
</page_skeleton>

Return ONLY valid JSON matching this exact schema — no markdown fencing, no commentary:

{
  "domain": "<specific domain and subdomain, e.g. 'cardiovascular medicine', 'distributed systems', 'securities regulation'>",
  "audience_level": "<one of: general | intermediate | intermediate-advanced | advanced>",
  "key_themes": ["<theme1>", "<theme2>", "<theme3>"]
}

Rules:

1. DOMAIN — Be specific, not generic. Use the most precise domain label the content supports:
   - ✅ "Linux kernel networking / eBPF" — specific subdomain
   - ✅ "corporate tax law / transfer pricing" — specific subdomain
   - ❌ "technology" — too broad
   - ❌ "science" — too broad
   - Medical content is "medicine" or a medical subdomain, NOT "science" or "biology"
   - Legal content is "law" or a legal subdomain, NOT "business"
   - Finance content is "finance" or a finance subdomain, NOT "business" or "economics"

2. AUDIENCE LEVEL — Judge by the vocabulary and assumed knowledge:
   - "general" — written for any adult reader, explains all concepts
   - "intermediate" — assumes some domain familiarity, defines advanced terms
   - "intermediate-advanced" — assumes working knowledge of the domain
   - "advanced" — assumes expert-level domain knowledge, no hand-holding

3. KEY THEMES — Extract 2-5 specific themes that capture what the content is about. Use the content's own terminology.`;
}

export function buildDetectPrompt(
  chunkText: string,
  domainContext: DomainClassification,
  previouslyDefined: string[]
): string {
  return `Find up to 8 terms in this ${domainContext.domain} text that a non-specialist adult would NOT know. Skip terms in the previously_defined list. Return ONLY valid JSON, no markdown fencing.

Domain: ${domainContext.domain} | Level: ${domainContext.audienceLevel}
Previously defined: ${previouslyDefined.length > 0 ? previouslyDefined.join(', ') : 'none'}

Text:
${chunkText}

Return JSON: {"terms":[{"term":"exact text","expansion":"if acronym else null","definition":"1-2 plain-English sentences, no jargon","in_context":"How this term is used in the text above","resources":[{"title":"...","url":"..."}]}]}

Rules: No jargon in definitions. Skip common words (app, browser, server, cloud). Skip terms the text itself defines. 1 resource link per term max.`;
}

/**
 * Strip markdown fencing from API responses.
 * ~45% of responses wrap JSON in ```json ... ``` despite prompt instructions.
 */
export function stripMarkdownFencing(text: string): string {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\s*```$/);
  if (fencedMatch) return fencedMatch[1].trim();
  return trimmed;
}
