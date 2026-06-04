/**
 * Creates <mark> DOM elements for term annotation.
 * This is infra — it touches the DOM.
 */

import type { DetectedTerm } from '../../commands/annotate-terms.js';

/**
 * Create a <mark> element wrapping the given text for a detected term.
 * Stores the full term data as a JSON data attribute so the popover
 * can read it without hitting chrome.storage.
 */
export function createTermMark(text: string, termId: string, termData?: DetectedTerm): HTMLElement {
  const mark = document.createElement('mark');
  mark.className = 'cr-term';
  mark.setAttribute('data-term-id', termId);
  if (termData) {
    mark.setAttribute('data-term-json', JSON.stringify({
      term: termData.term,
      expansion: termData.expansion,
      definition: termData.definition,
      inContext: termData.inContext,
      resources: termData.resources,
    }));
  }
  mark.textContent = text;
  return mark;
}
