/**
 * Fathom Service Worker (MV3 Background Script)
 *
 * Orchestrates the scan pipeline:
 * 1. Receive START_SCAN from popup
 * 2. Ask content script to extract page content
 * 3. Phase 1: classify domain via Claude API
 * 4. Phase 2: detect terms via Claude API
 * 5. Send terms to content script for DOM annotation
 * 6. Update ScanSession state throughout
 */

import { validateKey } from '../platform/infra/external-clients/anthropic/claude-client.js';
import { classifyDomain } from '../features/page-analysis/commands/classify-domain.js';
import { detectTerms } from '../features/page-analysis/commands/detect-terms.js';
import { ScanSession } from '../platform/domain/scan-session/scan-session.js';
import * as sessionStorage from '../platform/infra/scan-session/scan-session-storage.js';
import type { PageSkeleton, ContentChunk } from '../platform/domain/content-extraction/page-content.js';

console.log('Fathom service worker loaded');

const API_KEY_STORAGE = 'cr_api_key';

// Track in-flight scan for cancellation
let currentScanAbort: AbortController | null = null;

async function getApiKey(): Promise<string | null> {
  const result = await chrome.storage.local.get(API_KEY_STORAGE);
  return (result[API_KEY_STORAGE] as string) ?? null;
}

/**
 * Run the full scan pipeline for a tab.
 */
async function runScanPipeline(tabId: number): Promise<void> {
  // Double-click protection: only block if actively scanning
  const existingSession = await sessionStorage.load();
  const currentState = existingSession.state.kind;
  if (currentState === 'classifying' || currentState === 'scanning') {
    console.log('Scan already in progress, ignoring START_SCAN');
    return;
  }
  // Clear any previous complete/error state to allow a fresh scan
  if (currentState !== 'idle') {
    await sessionStorage.clear();
  }

  const apiKey = await getApiKey();
  if (!apiKey) {
    console.error('No API key configured');
    return;
  }

  // Create abort controller for this scan
  currentScanAbort = new AbortController();
  const { signal } = currentScanAbort;

  const session = new ScanSession();

  try {
    // --- Step 0: Inject content script on-demand ---
    // Using scripting.executeScript with activeTab — no host_permissions needed.
    // The content script is only injected when the user explicitly clicks "Scan".
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-script.js'],
    });
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ['styles/content.css'],
    });

    // --- Step 1: Extract content from the page ---
    const pageUrl = (await chrome.tabs.get(tabId)).url ?? '';
    session.startClassification(pageUrl);
    await sessionStorage.save(session);

    const extractResponse = await chrome.tabs.sendMessage(tabId, {
      type: 'EXTRACT_CONTENT',
    });

    if (signal.aborted) return;

    const skeleton = extractResponse.skeleton as PageSkeleton;
    const chunks = extractResponse.chunks as ContentChunk[];

    console.log('=== EXTRACTION DEBUG ===');
    console.log('Skeleton title:', skeleton?.title);
    console.log('Skeleton headings:', skeleton?.headings);
    console.log('Skeleton intro length:', skeleton?.introText?.length, 'chars');
    console.log('Skeleton intro preview:', skeleton?.introText?.substring(0, 200));
    console.log('Chunks count:', chunks?.length);
    chunks?.forEach((c, i) => {
      console.log(`Chunk ${i}: ${c.text.length} chars, ~${c.estimatedTokens} tokens, preview: "${c.text.substring(0, 100)}..."`);
    });
    console.log('=== END DEBUG ===');

    if (!skeleton || !chunks) {
      session.setError('network', 'Failed to extract page content');
      await sessionStorage.save(session);
      return;
    }

    // --- Step 2: Phase 1 — Domain classification ---
    console.log('Phase 1: Classifying domain...');
    const domainContext = await classifyDomain(skeleton, apiKey);

    if (signal.aborted) return;

    console.log('Domain classified:', domainContext);
    session.completeClassification(domainContext);
    await sessionStorage.save(session);

    // --- Step 3: Phase 2 — Term detection per chunk ---
    for (let i = 0; i < chunks.length; i++) {
      if (signal.aborted) return;

      const chunk = chunks[i];
      const chunkId = `chunk-${i}`;

      console.log(`Phase 2: Detecting terms in chunk ${i + 1}/${chunks.length}...`);
      session.startChunkScan(chunkId);
      await sessionStorage.save(session);

      const scanState = session.state;
      const previouslyDefined = scanState.kind === 'scanning'
        ? scanState.previouslyDefined
        : [];

      const terms = await detectTerms(
        chunk.text,
        domainContext,
        previouslyDefined,
        apiKey
      );

      if (signal.aborted) return;

      session.completeChunkScan(terms);
      await sessionStorage.save(session);

      // Send terms to content script for annotation
      if (terms.length > 0) {
        await chrome.tabs.sendMessage(tabId, {
          type: 'SCAN_UPDATE',
          terms,
        });
      }

      console.log(`Chunk ${i + 1}: ${terms.length} terms detected`);
    }

    // --- Step 4: Mark complete and start scroll scanning ---
    session.markComplete();
    await sessionStorage.save(session);

    // Tell content script to start progressive scroll scanning
    const completeState = session.state;
    if (completeState.kind === 'complete') {
      await chrome.tabs.sendMessage(tabId, {
        type: 'SCAN_COMPLETE',
        domainContext: completeState.domainContext,
        previouslyDefined: completeState.definedTerms.map(t => t.term.toLowerCase()),
        chunkTexts: chunks.map(c => c.text),
      });
    }

    // Update badge with term count
    const finalState = session.state;
    if (finalState.kind === 'complete' && finalState.termCount > 0) {
      await chrome.action.setBadgeText({ text: String(finalState.termCount), tabId });
      await chrome.action.setBadgeBackgroundColor({ color: '#4a90d9', tabId });
    }

    console.log('Scan complete:', session.state);
  } catch (err: unknown) {
    if (signal.aborted) {
      console.log('Scan cancelled');
      return;
    }

    const message = err instanceof Error ? err.message : 'Unknown error';

    if (message === 'AUTH_ERROR') {
      session.setError('auth', 'Invalid API key. Please update your key in settings.');
    } else {
      session.setError('network', message);
    }
    await sessionStorage.save(session);
    console.error('Scan pipeline error:', err);
  } finally {
    currentScanAbort = null;
  }
}

// --- Message handler ---
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'VALIDATE_KEY') {
    const { key } = message.payload as { key: string };
    validateKey(key).then(sendResponse);
    return true;
  }

  if (message.type === 'SCAN_CHUNK') {
    // Progressive scroll scanning — detect terms in a single chunk
    const { chunkText, domainContext, previouslyDefined } = message.payload as {
      chunkText: string;
      domainContext: { domain: string; audienceLevel: string; keyThemes: string[] };
      previouslyDefined: string[];
    };
    getApiKey().then(async (apiKey) => {
      if (!apiKey) {
        sendResponse({ terms: [] });
        return;
      }
      const terms = await detectTerms(chunkText, domainContext, previouslyDefined, apiKey);
      sendResponse({ terms });
    });
    return true;
  }

  if (message.type === 'START_SCAN') {
    // Get the active tab and run the pipeline
    chrome.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
      const tabId = tabs[0]?.id;
      if (!tabId) {
        sendResponse({ status: 'error', message: 'No active tab' });
        return;
      }
      // Run pipeline in background — don't block the message response
      sendResponse({ status: 'started' });
      await runScanPipeline(tabId);
    });
    return true;
  }

  return true;
});

// When tab navigates to a new URL: cancel any in-flight scan, clear stale session, clear badge
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.url) {
    // Cancel in-flight scan
    if (currentScanAbort) {
      console.log('Tab navigated — cancelling scan');
      currentScanAbort.abort();
    }
    // Clear stale session so the new page starts fresh
    const session = await sessionStorage.load();
    if (session.state.kind !== 'idle') {
      console.log('Tab navigated — clearing stale session');
      await sessionStorage.clear();
    }
    // Clear badge
    await chrome.action.setBadgeText({ text: '', tabId });
  }
});

chrome.tabs.onRemoved.addListener(async () => {
  if (currentScanAbort) {
    console.log('Tab closed — cancelling scan');
    currentScanAbort.abort();
  }
  await sessionStorage.clear();
});
