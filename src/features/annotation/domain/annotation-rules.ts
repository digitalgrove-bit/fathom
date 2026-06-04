/**
 * Annotation rules — pure logic, no DOM access.
 * Determines which elements/terms should be annotated.
 */

/** Tags where terms should NOT be annotated */
const SKIP_INSIDE_TAGS = new Set([
  'A', 'BUTTON', 'CODE', 'PRE', 'STRONG', 'EM', 'MARK',
  'INPUT', 'TEXTAREA', 'SELECT', 'SCRIPT', 'STYLE',
  'NAV', 'FOOTER', 'SVG',
]);

/** Check if a tag name is one we should skip annotations inside */
export function isAnnotationSkipZone(tagName: string): boolean {
  return SKIP_INSIDE_TAGS.has(tagName.toUpperCase());
}

/**
 * Check if a text node is inside a skip zone by walking up its ancestor chain.
 * Accepts an array of ancestor tag names (caller extracts from DOM).
 */
export function isInsideSkipZone(ancestorTags: string[]): boolean {
  return ancestorTags.some(tag => SKIP_INSIDE_TAGS.has(tag.toUpperCase()));
}

/**
 * Find the first occurrence of a term in a text string.
 * Returns the index or -1 if not found.
 * Uses case-insensitive word-boundary matching.
 */
export function findTermInText(text: string, term: string): number {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}\\b`, 'i');
  const match = regex.exec(text);
  return match ? match.index : -1;
}
