/**
 * Fathom Popup Script
 *
 * Thin shell — reads ScanSession state and dispatches commands.
 * No business logic here.
 */

import { ChromeApiKeyStorage } from '../../platform/infra/config/api-key-storage.js';
import type { ScanState } from '../../platform/domain/scan-session/scan-states.js';

const apiKeyStore = new ChromeApiKeyStorage();
const SESSION_STORAGE_KEY = 'scanSession';

// --- DOM references ---
let setupScreen: HTMLElement;
let mainScreen: HTMLElement;
let scanBtn: HTMLButtonElement;
let scanInfo: HTMLElement;
let termCount: HTMLElement;
let domainLabel: HTMLElement;
let termsList: HTMLElement;
let termsUl: HTMLElement;
let clearBtn: HTMLButtonElement;
let setupError: HTMLElement;
let apiKeyInput: HTMLInputElement;
let saveKeyBtn: HTMLButtonElement;
let removeKeyBtn: HTMLElement | null;

async function init(): Promise<void> {
  // Grab DOM elements
  setupScreen = document.getElementById('setup-screen')!;
  mainScreen = document.getElementById('main-screen')!;
  scanBtn = document.getElementById('scan-btn') as HTMLButtonElement;
  scanInfo = document.getElementById('scan-info')!;
  termCount = document.getElementById('term-count')!;
  domainLabel = document.getElementById('domain-label')!;
  termsList = document.getElementById('terms-list')!;
  termsUl = document.getElementById('terms-ul')!;
  clearBtn = document.getElementById('clear-btn') as HTMLButtonElement;
  setupError = document.getElementById('setup-error')!;
  apiKeyInput = document.getElementById('api-key-input') as HTMLInputElement;
  saveKeyBtn = document.getElementById('save-key-btn') as HTMLButtonElement;
  removeKeyBtn = document.getElementById('remove-key-btn');

  // Check if API key exists
  const existingKey = await apiKeyStore.getKey();

  if (existingKey) {
    setupScreen.style.display = 'none';
    mainScreen.style.display = 'block';
  } else {
    setupScreen.style.display = 'block';
    mainScreen.style.display = 'none';
  }

  // Show current scan state if any
  await refreshScanState();

  // Wire up scan button
  scanBtn.addEventListener('click', async () => {
    scanBtn.disabled = true;
    scanBtn.textContent = 'Scanning...';

    try {
      await chrome.runtime.sendMessage({ type: 'START_SCAN' });
      // Start polling for state updates
      startStatePolling();
    } catch (error) {
      console.error('Scan failed:', error);
      scanBtn.disabled = false;
      scanBtn.textContent = 'Scan This Page';
    }
  });

  // Wire up save key button
  saveKeyBtn.addEventListener('click', async () => {
    const key = apiKeyInput.value.trim();

    if (!key) {
      setupError.textContent = 'API key is required';
      setupError.style.display = 'block';
      return;
    }

    setupError.style.display = 'none';
    saveKeyBtn.disabled = true;
    saveKeyBtn.textContent = 'Validating...';

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'VALIDATE_KEY',
        payload: { key },
      });

      if (response.valid) {
        await apiKeyStore.saveKey(key);
        apiKeyInput.value = '';
        setupScreen.style.display = 'none';
        mainScreen.style.display = 'block';
      } else {
        setupError.textContent = response.error;
        setupError.style.display = 'block';
      }
    } catch {
      setupError.textContent = 'Unexpected error. Please try again.';
      setupError.style.display = 'block';
    } finally {
      saveKeyBtn.disabled = false;
      saveKeyBtn.textContent = 'Save & Start';
    }
  });

  // Wire up settings button
  const settingsBtn = document.getElementById('settings-btn')!;
  settingsBtn.addEventListener('click', () => {
    mainScreen.style.display = 'none';
    setupScreen.style.display = 'block';
    if (removeKeyBtn) removeKeyBtn.style.display = 'block';
  });

  // Wire up remove key button
  if (removeKeyBtn) {
    removeKeyBtn.addEventListener('click', async () => {
      await apiKeyStore.removeKey();
      apiKeyInput.value = '';
      setupError.style.display = 'none';
      removeKeyBtn!.style.display = 'none';
      mainScreen.style.display = 'none';
      setupScreen.style.display = 'block';
    });
  }

  // Wire up export button
  const exportBtn = document.getElementById('export-btn') as HTMLButtonElement;
  exportBtn.addEventListener('click', async () => {
    const result = await chrome.storage.local.get(SESSION_STORAGE_KEY);
    const json = result[SESSION_STORAGE_KEY] as string | undefined;
    if (!json) return;

    const state: ScanState = JSON.parse(json);
    if (state.kind !== 'complete' && state.kind !== 'scanning') return;

    const title = state.pageUrl.split('/').pop()?.replace(/-/g, ' ') ?? 'Untitled';
    const domain = state.domainContext.domain;
    const tags = domain.split(/[\/,]/).map(t => `#${t.trim().replace(/\s+/g, '-')}`).join(' ');
    const date = new Date().toISOString().split('T')[0];

    let md = `# ${title}\n`;
    md += `**Domain:** ${domain}\n`;
    md += `**Source:** ${state.pageUrl}\n`;
    md += `**Scanned:** ${date}\n\n`;
    md += `${tags}\n\n`;
    md += `---\n\n`;
    md += `## Key Terms (${state.definedTerms.length})\n\n`;

    for (const term of state.definedTerms) {
      md += `### ${term.term}`;
      if (term.expansion) md += ` (${term.expansion})`;
      md += `\n`;
      md += `${term.definition}\n\n`;
      if (term.inContext) {
        md += `> ${term.inContext}\n\n`;
      }
    }

    await navigator.clipboard.writeText(md);
    exportBtn.textContent = 'Copied to clipboard!';
    setTimeout(() => { exportBtn.textContent = 'Export to Markdown'; }, 2000);
  });

  // Wire up clear button
  clearBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.tabs.sendMessage(tab.id, { type: 'CLEAR_SCAN' });
    }
    await chrome.storage.local.remove(SESSION_STORAGE_KEY);
    resetScanUI();
  });
}

/**
 * Read ScanSession from storage and update the popup UI.
 * Only shows results if the session belongs to the current tab's URL.
 */
async function refreshScanState(): Promise<void> {
  const result = await chrome.storage.local.get(SESSION_STORAGE_KEY);
  const json = result[SESSION_STORAGE_KEY] as string | undefined;
  if (!json) {
    resetScanUI();
    return;
  }

  const state: ScanState = JSON.parse(json);

  // Check if session belongs to the current page
  if (state.kind !== 'idle') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const currentUrl = tab?.url ?? '';
    const sessionUrl = 'pageUrl' in state ? state.pageUrl : '';
    if (sessionUrl && currentUrl && sessionUrl !== currentUrl) {
      // Stale session from a different page — show fresh UI
      resetScanUI();
      return;
    }
  }

  renderState(state);
}

function renderState(state: ScanState): void {
  switch (state.kind) {
    case 'idle':
      resetScanUI();
      break;

    case 'classifying':
      scanBtn.disabled = true;
      scanBtn.textContent = 'Classifying page...';
      break;

    case 'scanning':
      scanBtn.disabled = true;
      scanBtn.textContent = `Scanning... (${state.termCount} terms)`;
      scanInfo.style.display = 'block';
      termCount.textContent = `${state.termCount} terms found (scanning...)`;
      domainLabel.textContent = `Domain: ${state.domainContext.domain}`;
      renderTermList(state.definedTerms.map(t => t.term));
      break;

    case 'complete':
      scanBtn.disabled = false;
      scanBtn.textContent = 'Scan This Page';
      scanInfo.style.display = 'block';
      termCount.textContent = `This page: ${state.termCount} terms found`;
      domainLabel.textContent = `Domain: ${state.domainContext.domain}`;
      renderTermList(state.definedTerms.map(t => t.term));
      document.getElementById('export-btn')!.style.display = 'block';
      clearBtn.style.display = 'block';
      break;

    case 'error':
      scanBtn.disabled = false;
      scanBtn.textContent = 'Scan This Page';
      scanInfo.style.display = 'block';
      termCount.textContent = state.message;
      termCount.style.color = '#d32f2f';
      break;
  }
}

function renderTermList(terms: string[]): void {
  if (terms.length === 0) {
    termsList.style.display = 'none';
    return;
  }
  termsList.style.display = 'block';
  termsUl.innerHTML = '';
  for (const term of terms) {
    const li = document.createElement('li');
    const check = document.createElement('span');
    check.className = 'cr-term-check';
    check.textContent = '✓ ';
    li.appendChild(check);
    li.appendChild(document.createTextNode(term));
    li.title = `Click to scroll to "${term}" on the page`;
    li.addEventListener('click', async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'SCROLL_TO_TERM',
          term,
        });
        window.close(); // Close popup so user sees the page
      }
    });
    termsUl.appendChild(li);
  }
}

function resetScanUI(): void {
  scanBtn.disabled = false;
  scanBtn.textContent = 'Scan This Page';
  scanInfo.style.display = 'none';
  termsList.style.display = 'none';
  document.getElementById('export-btn')!.style.display = 'none';
  clearBtn.style.display = 'none';
  termCount.style.color = '';
}

let pollInterval: ReturnType<typeof setInterval> | null = null;

function startStatePolling(): void {
  stopStatePolling();
  pollInterval = setInterval(async () => {
    const result = await chrome.storage.local.get(SESSION_STORAGE_KEY);
    const json = result[SESSION_STORAGE_KEY] as string | undefined;
    if (!json) return;
    const state: ScanState = JSON.parse(json);
    renderState(state);
    // Stop polling when scan is done or errored
    if (state.kind === 'complete' || state.kind === 'error' || state.kind === 'idle') {
      stopStatePolling();
    }
  }, 500);
}

function stopStatePolling(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

document.addEventListener('DOMContentLoaded', init);
