/**
 * DOM traversal for content extraction.
 * This is the ONLY file that touches document.* APIs.
 */

import type { PageSkeleton, ContentChunk } from '../../domain/content-extraction/page-content.js';
import {
  isSkipZone,
  isSkipContent,
  isHeadingTag,
  estimateTokens,
  truncateToTokenCap,
  isParagraphBoundary,
  SKELETON_TOKEN_CAP,
  CHUNK_TOKEN_CAP,
} from '../../domain/content-extraction/extraction-rules.js';

/**
 * Find the main content area of the page.
 * Prefers <article>, falls back to <main>, then <body>.
 */
function findContentRoot(): Element {
  return (
    document.querySelector('article') ??
    document.querySelector('main') ??
    document.body
  );
}

/**
 * Check if an element is inside a skip zone.
 */
function isInsideSkipZone(el: Element): boolean {
  let current: Element | null = el;
  while (current && current !== document.body) {
    if (isSkipZone(current.tagName)) return true;
    current = current.parentElement;
  }
  return false;
}

/**
 * Extract a lightweight page skeleton for domain classification.
 * ~500 tokens: title, URL, headings (h1-h4), first 3 paragraphs, meta description.
 */
export function extractPageSkeleton(): PageSkeleton {
  const title = document.title || '';
  const url = window.location.href;

  // Meta description
  const metaEl = document.querySelector('meta[name="description"]');
  const metaDescription = metaEl?.getAttribute('content') ?? '';

  // Headings h1-h4, skipping those inside nav/footer/aside
  const headings: string[] = [];
  const headingEls = document.querySelectorAll('h1, h2, h3, h4');
  for (const h of headingEls) {
    if (!isInsideSkipZone(h)) {
      const text = h.textContent?.trim();
      if (text) headings.push(text);
    }
  }

  // First 3 paragraphs from the content root, skipping skip zones
  const contentRoot = findContentRoot();
  const paragraphs: string[] = [];
  const pEls = contentRoot.querySelectorAll('p');
  for (const p of pEls) {
    if (paragraphs.length >= 3) break;
    if (isInsideSkipZone(p)) continue;
    if (isSkipContent(p.parentElement?.tagName ?? '')) continue;
    const text = p.textContent?.trim();
    if (text && text.length > 20) {
      paragraphs.push(text);
    }
  }

  const introText = truncateToTokenCap(paragraphs.join('\n\n'), SKELETON_TOKEN_CAP);

  return { title, url, headings, introText, metaDescription };
}

/**
 * Collect paragraph-level text elements from the content root,
 * skipping code blocks, nav, footer, etc.
 */
function collectParagraphElements(root: Element): { text: string; element: Element }[] {
  const results: { text: string; element: Element }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      const el = node as Element;
      if (isSkipZone(el.tagName) || isSkipContent(el.tagName)) {
        return NodeFilter.FILTER_REJECT; // skip entire subtree
      }
      if (isParagraphBoundary(el.tagName)) {
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_SKIP; // descend into children
    },
  });

  let node: Node | null;
  while ((node = walker.nextNode())) {
    const el = node as Element;
    const text = el.textContent?.trim();
    if (text) {
      results.push({ text, element: el });
    }
  }

  return results;
}

/**
 * Check if an element is within the visible viewport + buffer zone.
 * Buffer = 2 viewport heights below current scroll position.
 */
function isInViewportRange(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const rangeTop = 0; // top of viewport
  const rangeBottom = viewportHeight * 3; // viewport + 2 buffer units
  // Element is in range if its bottom is below rangeTop and its top is above rangeBottom
  return rect.bottom >= rangeTop && rect.top <= rangeBottom;
}

/**
 * Extract visible viewport text as paragraph-aligned chunks, each ≤1500 tokens.
 * Covers visible viewport + 2 viewport-heights of buffer.
 */
export function extractViewportChunks(): ContentChunk[] {
  const contentRoot = findContentRoot();
  const paragraphs = collectParagraphElements(contentRoot);

  // Filter to elements in viewport range
  const visible = paragraphs.filter(p => isInViewportRange(p.element));

  if (visible.length === 0) return [];

  // Group paragraphs into chunks respecting the token cap
  const chunks: ContentChunk[] = [];
  let currentTexts: string[] = [];
  let currentElements: Element[] = [];
  let currentTokens = 0;
  let paragraphIndex = 0;
  const firstParagraphIndex = paragraphs.indexOf(visible[0]);

  for (const para of visible) {
    const paraTokens = estimateTokens(para.text);

    // If a single paragraph exceeds the cap, it becomes its own chunk
    if (paraTokens > CHUNK_TOKEN_CAP) {
      // Flush any accumulated content first
      if (currentTexts.length > 0) {
        chunks.push({
          text: currentTexts.join('\n\n'),
          paragraphIndex: firstParagraphIndex + paragraphIndex - currentTexts.length,
          estimatedTokens: currentTokens,
          elementRefs: currentElements,
        });
        currentTexts = [];
        currentElements = [];
        currentTokens = 0;
      }
      // Oversized paragraph as its own chunk
      chunks.push({
        text: para.text,
        paragraphIndex: firstParagraphIndex + paragraphIndex,
        estimatedTokens: paraTokens,
        elementRefs: [para.element],
      });
      paragraphIndex++;
      continue;
    }

    // Would adding this paragraph exceed the cap?
    if (currentTokens + paraTokens > CHUNK_TOKEN_CAP && currentTexts.length > 0) {
      chunks.push({
        text: currentTexts.join('\n\n'),
        paragraphIndex: firstParagraphIndex + paragraphIndex - currentTexts.length,
        estimatedTokens: currentTokens,
        elementRefs: currentElements,
      });
      currentTexts = [];
      currentElements = [];
      currentTokens = 0;
    }

    currentTexts.push(para.text);
    currentElements.push(para.element);
    currentTokens += paraTokens;
    paragraphIndex++;
  }

  // Flush remaining
  if (currentTexts.length > 0) {
    chunks.push({
      text: currentTexts.join('\n\n'),
      paragraphIndex: firstParagraphIndex + paragraphIndex - currentTexts.length,
      estimatedTokens: currentTokens,
      elementRefs: currentElements,
    });
  }

  return chunks;
}
