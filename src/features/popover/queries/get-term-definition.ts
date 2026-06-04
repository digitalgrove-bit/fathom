/**
 * Look up a term's definition data from the ScanSession in chrome.storage.
 * Read-only — no mutation.
 */

import type { DetectedTerm, ScanState } from '../../../platform/domain/scan-session/scan-states.js';

const SESSION_STORAGE_KEY = 'scanSession';

export async function getTermDefinition(termId: string): Promise<DetectedTerm | null> {
  const result = await chrome.storage.local.get(SESSION_STORAGE_KEY);
  const json = result[SESSION_STORAGE_KEY] as string | undefined;
  if (!json) return null;

  const state: ScanState = JSON.parse(json);
  if (state.kind !== 'scanning' && state.kind !== 'complete') return null;

  return state.definedTerms.find(t => t.termId === termId) ?? null;
}
