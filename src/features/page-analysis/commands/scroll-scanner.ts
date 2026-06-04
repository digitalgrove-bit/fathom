/**
 * Scroll-triggered progressive scanning.
 * Watches scroll position and requests new chunk scans
 * as the user reads further down the page.
 *
 * Runs in the content script.
 */

import { extractViewportChunks } from '../../../platform/infra/content-extraction/dom-extractor.js';
import { annotateTerms } from '../../annotation/commands/annotate-terms.js';
import { initPopoverListeners } from '../../popover/commands/show-popover.js';
import type { ContentChunk } from '../../../platform/domain/content-extraction/page-content.js';

const SCROLL_DEBOUNCE_MS = 500;
let scrollTimeout: ReturnType<typeof setTimeout> | null = null;
let isScrollScanActive = false;
let scannedChunkTexts = new Set<string>();
let domainContext: { domain: string; audienceLevel: string; keyThemes: string[] } | null = null;
let previouslyDefined: string[] = [];

/**
 * Start listening for scroll events to progressively scan new content.
 * Called after the initial scan completes.
 */
export function startScrollScanning(
  initialDomainContext: { domain: string; audienceLevel: string; keyThemes: string[] },
  initialPreviouslyDefined: string[],
  initialChunkTexts: string[]
): void {
  if (isScrollScanActive) return;
  isScrollScanActive = true;
  domainContext = initialDomainContext;
  previouslyDefined = [...initialPreviouslyDefined];

  // Track which chunks we've already scanned
  for (const text of initialChunkTexts) {
    scannedChunkTexts.add(text.substring(0, 100)); // Use first 100 chars as key
  }

  window.addEventListener('scroll', handleScroll, { passive: true });
  console.log('Fathom: scroll scanning active');
}

export function stopScrollScanning(): void {
  isScrollScanActive = false;
  window.removeEventListener('scroll', handleScroll);
  if (scrollTimeout) {
    clearTimeout(scrollTimeout);
    scrollTimeout = null;
  }
  scannedChunkTexts.clear();
  domainContext = null;
  previouslyDefined = [];
}

function handleScroll(): void {
  if (!isScrollScanActive) return;
  if (scrollTimeout) clearTimeout(scrollTimeout);

  scrollTimeout = setTimeout(async () => {
    await scanNewChunks();
  }, SCROLL_DEBOUNCE_MS);
}

async function scanNewChunks(): Promise<void> {
  if (!domainContext) return;

  // Extract chunks for the current viewport position
  const chunks = extractViewportChunks();

  // Filter to chunks we haven't scanned yet
  const newChunks = chunks.filter(chunk => {
    const key = chunk.text.substring(0, 100);
    return !scannedChunkTexts.has(key);
  });

  if (newChunks.length === 0) return;

  console.log(`Fathom: scroll detected ${newChunks.length} new chunk(s) to scan`);

  // Scan each new chunk
  for (const chunk of newChunks) {
    const key = chunk.text.substring(0, 100);
    scannedChunkTexts.add(key);

    try {
      // Ask service worker to detect terms in this chunk
      const response = await chrome.runtime.sendMessage({
        type: 'SCAN_CHUNK',
        payload: {
          chunkText: chunk.text,
          domainContext,
          previouslyDefined,
        },
      });

      if (response?.terms && response.terms.length > 0) {
        // Annotate the new terms
        const count = annotateTerms(response.terms);
        initPopoverListeners();
        console.log(`Fathom: scroll scan annotated ${count} new terms`);

        // Update previouslyDefined to avoid duplicates in future chunks
        for (const term of response.terms) {
          previouslyDefined.push(term.term.toLowerCase());
        }
      }
    } catch (err) {
      console.warn('Fathom: scroll chunk scan failed:', err);
    }
  }
}
