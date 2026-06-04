const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const API_TIMEOUT_MS = 10_000;

export type ValidationResult =
  | { valid: true }
  | { valid: false; error: string };

export async function validateKey(apiKey: string): Promise<ValidationResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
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
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Say hello' }],
      }),
      signal: controller.signal,
    });

    if (response.ok) {
      return { valid: true };
    }

    if (response.status === 401) {
      return { valid: false, error: 'Invalid API key. Please check your key and try again.' };
    }

    if (response.status === 429) {
      return { valid: false, error: 'API rate limited. Please wait a moment and try again.' };
    }

    return { valid: false, error: `API error (${response.status}). Please try again.` };
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { valid: false, error: 'Request timed out. Please check your connection and try again.' };
    }
    return { valid: false, error: 'Network error. Please check your connection and try again.' };
  } finally {
    clearTimeout(timeoutId);
  }
}
