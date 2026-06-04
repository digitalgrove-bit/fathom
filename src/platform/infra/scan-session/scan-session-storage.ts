/**
 * Persistence layer for ScanSession using chrome.storage.local.
 * Only file in the scan-session module that touches chrome.* APIs.
 */

import type { ScanState } from '../../domain/scan-session/scan-states.js';
import { ScanSession } from '../../domain/scan-session/scan-session.js';

const STORAGE_KEY = 'scanSession';

export function serialize(session: ScanSession): string {
  return JSON.stringify(session.state);
}

export function deserialize(json: string): ScanSession {
  const state: ScanState = JSON.parse(json);
  return new ScanSession(state);
}

export async function save(session: ScanSession): Promise<void> {
  const json = serialize(session);
  await chrome.storage.local.set({ [STORAGE_KEY]: json });
}

export async function load(): Promise<ScanSession> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const json = result[STORAGE_KEY] as string | undefined;
  if (!json) return new ScanSession();
  return deserialize(json);
}

export async function clear(): Promise<void> {
  await chrome.storage.local.remove(STORAGE_KEY);
}
