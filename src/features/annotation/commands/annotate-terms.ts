/**
 * Annotate terms command — walks DOM text nodes, wraps first occurrence
 * of each detected term in <mark class="cr-term">.
 */

import { isAnnotationSkipZone, findTermInText } from '../domain/annotation-rules.js';
import { createTermMark } from '../infra/mappers/term-to-mark.js';

export interface DetectedTerm {
  term: string;
  termId: string;
  expansion?: string;
  definition: string;
  inContext: string;
  resources: { title: string; url: string }[];
}

/**
 * Check if a node is inside an annotation skip zone.
 */
function isNodeInSkipZone(node: Node): boolean {
  let current: Node | null = node.parentNode;
  while (current && current !== document.body) {
    if (current instanceof Element && isAnnotationSkipZone(current.tagName)) {
      return true;
    }
    current = current.parentNode;
  }
  return false;
}

/**
 * Collect all text nodes under a root, filtering out skip zones.
 */
function collectTextNodes(root: Node): Text[] {
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;
      if (isNodeInSkipZone(node)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let n: Node | null;
  while ((n = walker.nextNode())) {
    textNodes.push(n as Text);
  }
  return textNodes;
}

/**
 * Annotate the first occurrence of each term in the page DOM.
 * Only wraps terms found in a single text node (no cross-boundary matching).
 */
export function annotateTerms(terms: DetectedTerm[]): number {
  const contentRoot =
    document.querySelector('article') ??
    document.querySelector('main') ??
    document.body;

  let annotatedCount = 0;
  const annotatedTerms = new Set<string>();

  // Process each term — find first occurrence, annotate it
  for (const term of terms) {
    if (annotatedTerms.has(term.term.toLowerCase())) continue;

    // Re-collect text nodes each time since we mutate the DOM
    const textNodes = collectTextNodes(contentRoot);

    for (const textNode of textNodes) {
      const text = textNode.textContent ?? '';
      const index = findTermInText(text, term.term);

      if (index === -1) continue;

      // Found the term in this text node — split and wrap
      const before = text.slice(0, index);
      const matched = text.slice(index, index + term.term.length);
      const after = text.slice(index + term.term.length);

      const mark = createTermMark(matched, term.termId, term);

      const parent = textNode.parentNode;
      if (!parent) continue;

      // Replace the text node with: before + <mark> + after
      if (before) {
        parent.insertBefore(document.createTextNode(before), textNode);
      }
      parent.insertBefore(mark, textNode);
      if (after) {
        parent.insertBefore(document.createTextNode(after), textNode);
      }
      parent.removeChild(textNode);

      annotatedTerms.add(term.term.toLowerCase());
      annotatedCount++;
      break; // First occurrence only
    }
  }

  return annotatedCount;
}
