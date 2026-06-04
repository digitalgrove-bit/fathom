/**
 * Phase 1: Send page skeleton to Claude API for domain classification.
 * Runs in the service worker.
 */

import type { PageSkeleton } from '../../../platform/domain/content-extraction/page-content.js';
import type { DomainClassification } from '../../../platform/domain/scan-session/scan-states.js';
import { buildClassifyPrompt, stripMarkdownFencing } from '../domain/prompt-templates.js';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

const FALLBACK_CLASSIFICATION: DomainClassification = {
  domain: 'general',
  audienceLevel: 'general',
  keyThemes: [],
};

export async function classifyDomain(
  skeleton: PageSkeleton,
  apiKey: string
): Promise<DomainClassification> {
  try {
    const prompt = buildClassifyPrompt(skeleton);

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
        max_tokens: 500,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (response.status === 401) {
      throw new Error('AUTH_ERROR');
    }

    if (!response.ok) {
      console.warn(`Phase 1 API error: ${response.status}. Falling back to general classification.`);
      return FALLBACK_CLASSIFICATION;
    }

    const data = await response.json();
    const text = data.content?.[0]?.text ?? '';
    const cleaned = stripMarkdownFencing(text);
    const parsed = JSON.parse(cleaned);

    return {
      domain: parsed.domain ?? 'general',
      audienceLevel: parsed.audience_level ?? 'general',
      keyThemes: parsed.key_themes ?? [],
    };
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'AUTH_ERROR') {
      throw err;
    }
    console.warn('Phase 1 failed, falling back to general classification:', err);
    return FALLBACK_CLASSIFICATION;
  }
}
