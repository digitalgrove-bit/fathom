/**
 * Phase 2: Send content chunk + domain context to Claude API for term detection.
 * Runs in the service worker.
 */

import type { DomainClassification, DetectedTerm } from '../../../platform/domain/scan-session/scan-states.js';
import { buildDetectPrompt, stripMarkdownFencing } from '../domain/prompt-templates.js';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

export async function detectTerms(
  chunkText: string,
  domainContext: DomainClassification,
  previouslyDefined: string[],
  apiKey: string
): Promise<DetectedTerm[]> {
  try {
    const prompt = buildDetectPrompt(chunkText, domainContext, previouslyDefined);

    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      console.warn(`Phase 2 API error: ${response.status}. Skipping chunk.`);
      return [];
    }

    const data = await response.json();
    const text = data.content?.[0]?.text ?? '';
    const cleaned = stripMarkdownFencing(text);
    const parsed = JSON.parse(cleaned);

    if (!Array.isArray(parsed.terms)) return [];

    return parsed.terms.map((t: Record<string, unknown>, i: number) => ({
      term: String(t.term ?? ''),
      termId: `term-${Date.now()}-${i}`,
      expansion: t.expansion != null ? String(t.expansion) : undefined,
      definition: String(t.definition ?? ''),
      inContext: String(t.in_context ?? ''),
      resources: Array.isArray(t.resources)
        ? t.resources.map((r: Record<string, unknown>) => ({
            title: String(r.title ?? ''),
            url: String(r.url ?? ''),
          }))
        : [],
    }));
  } catch (err) {
    console.warn('Phase 2 chunk failed:', err);
    return [];
  }
}
