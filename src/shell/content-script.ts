/**
 * Fathom Content Script
 *
 * Injected into web pages. Handles:
 * - Content extraction (DOM reading)
 * - Term annotation (DOM writing)
 * - Popover display (DOM overlay)
 */

import { extractPageSkeleton, extractViewportChunks } from '../platform/infra/content-extraction/dom-extractor.js';
import { annotateTerms } from '../features/annotation/commands/annotate-terms.js';
import { clearAnnotations } from '../features/annotation/commands/clear-annotations.js';
import { initPopoverListeners } from '../features/popover/commands/show-popover.js';
import { startScrollScanning, stopScrollScanning } from '../features/page-analysis/commands/scroll-scanner.js';

// Prevent double-injection
if ((window as unknown as Record<string, boolean>).__fathomLoaded) {
  console.log('Fathom content script already loaded — skipping');
} else {
(window as unknown as Record<string, boolean>).__fathomLoaded = true;
console.log('Fathom content script loaded');

// Message handler — receives commands from service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'EXTRACT_CONTENT') {
    console.log('EXTRACT_CONTENT received');
    const skeleton = extractPageSkeleton();
    const chunks = extractViewportChunks();
    console.log('PageSkeleton:', skeleton);
    console.log('ContentChunks:', chunks);
    sendResponse({ status: 'ok', skeleton, chunks });
  }

  if (message.type === 'SCAN_UPDATE') {
    console.log('SCAN_UPDATE received', message);
    const count = annotateTerms(message.terms ?? []);
    console.log(`Annotated ${count} terms`);
    // Initialize popover listeners after first annotation
    initPopoverListeners();
    sendResponse({ status: 'ok', annotatedCount: count });
  }

  if (message.type === 'SCROLL_TO_TERM') {
    const term = message.term as string;
    // Find the <mark> element for this term
    const marks = document.querySelectorAll('.cr-term');
    for (const mark of marks) {
      if (mark.textContent?.toLowerCase() === term.toLowerCase()) {
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // Briefly highlight it
        const el = mark as HTMLElement;
        const origBg = el.style.backgroundColor;
        el.style.backgroundColor = '#f0d48a88';
        setTimeout(() => { el.style.backgroundColor = origBg; }, 2000);
        break;
      }
    }
    sendResponse({ status: 'ok' });
  }

  if (message.type === 'SCAN_COMPLETE') {
    console.log('SCAN_COMPLETE received — starting scroll scanning');
    const { domainContext, previouslyDefined, chunkTexts } = message;
    startScrollScanning(domainContext, previouslyDefined, chunkTexts);
    sendResponse({ status: 'ok' });
  }

  if (message.type === 'CLEAR_SCAN') {
    console.log('CLEAR_SCAN received');
    stopScrollScanning();
    const removed = clearAnnotations();
    console.log(`Cleared ${removed} annotations`);
    sendResponse({ status: 'ok', removedCount: removed });
  }

  return true;
});
} // end double-injection guard
