/**
 * Pure extraction logic — skip zones, token caps, chunk boundaries.
 * NO DOM access. Testable without a browser.
 */

/** Tags to skip when extracting content */
const SKIP_ZONE_TAGS = new Set([
  'NAV', 'FOOTER', 'ASIDE', 'HEADER',
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG',
]);

/** Tags whose text content is excluded from chunks */
const SKIP_CONTENT_TAGS = new Set([
  'CODE', 'PRE', 'SCRIPT', 'STYLE',
  'NAV', 'FOOTER', 'NOSCRIPT', 'SVG',
]);

/** Tags that define paragraph boundaries for chunking */
const PARAGRAPH_BOUNDARY_TAGS = new Set([
  'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'BLOCKQUOTE', 'DT', 'DD',
]);

/** Max tokens for the skeleton intro text (~500 tokens) */
export const SKELETON_TOKEN_CAP = 500;

/** Max tokens per content chunk — kept small for faster API responses */
export const CHUNK_TOKEN_CAP = 530;

/** Rough token estimate: words * 1.3 */
export function estimateTokens(text: string): number {
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return Math.ceil(wordCount * 1.3);
}

/** Check if a tag name is a skip zone (nav, footer, etc.) */
export function isSkipZone(tagName: string): boolean {
  return SKIP_ZONE_TAGS.has(tagName.toUpperCase());
}

/** Check if a tag's content should be excluded from extraction */
export function isSkipContent(tagName: string): boolean {
  return SKIP_CONTENT_TAGS.has(tagName.toUpperCase());
}

/** Check if a tag defines a paragraph boundary for chunking */
export function isParagraphBoundary(tagName: string): boolean {
  return PARAGRAPH_BOUNDARY_TAGS.has(tagName.toUpperCase());
}

/** Truncate text to stay within a token cap, breaking at word boundary */
export function truncateToTokenCap(text: string, cap: number): string {
  if (estimateTokens(text) <= cap) return text;

  const words = text.split(/\s+/).filter(Boolean);
  const targetWords = Math.floor(cap / 1.3);
  return words.slice(0, targetWords).join(' ');
}

/** Check if a heading tag (h1-h4) */
export function isHeadingTag(tagName: string): boolean {
  return /^H[1-4]$/i.test(tagName);
}
