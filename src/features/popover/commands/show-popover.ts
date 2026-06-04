/**
 * Popover display command — shows/hides the definition popover
 * when users hover or click on annotated terms.
 */

import { type PopoverContent } from '../domain/popover-content.js';

const HOVER_DELAY_MS = 300;
const POPOVER_ID = 'cr-popover';

let hoverTimeout: ReturnType<typeof setTimeout> | null = null;
let currentPopover: HTMLElement | null = null;
let currentTermId: string | null = null;
let isPinned = false;

/**
 * Read term data from the data-term-json attribute on a <mark> element.
 */
function readTermData(el: HTMLElement): PopoverContent | null {
  const json = el.getAttribute('data-term-json');
  if (!json) return null;
  try {
    const data = JSON.parse(json);
    return {
      term: data.term ?? '',
      expansion: data.expansion ?? null,
      definition: data.definition ?? '',
      bridgeSentence: data.inContext ?? '',
      resources: Array.isArray(data.resources) ? data.resources : [],
    };
  } catch {
    return null;
  }
}

/**
 * Initialize popover listeners on all cr-term elements.
 * Should be called after terms are annotated.
 */
let listenersInitialized = false;
export function initPopoverListeners(): void {
  if (listenersInitialized) return;
  listenersInitialized = true;
  console.log('Fathom: popover listeners initialized');
  // Use event delegation on the document body
  document.body.addEventListener('mouseover', handleMouseOver);
  document.body.addEventListener('mouseout', handleMouseOut);
  document.body.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeydown);
}

function handleMouseOver(e: Event): void {
  const target = (e.target as Element).closest('.cr-term');
  if (!target) return;
  if (isPinned) return; // Don't show hover popover when one is pinned

  const termId = target.getAttribute('data-term-id');
  if (!termId || termId === currentTermId) return;

  // Clear any existing hover timeout
  if (hoverTimeout) clearTimeout(hoverTimeout);

  hoverTimeout = setTimeout(() => {
    const content = readTermData(target as HTMLElement);
    if (!content) return;
    showPopover(content, target as HTMLElement, false);
    currentTermId = termId;
  }, HOVER_DELAY_MS);
}

function handleMouseOut(e: Event): void {
  if (isPinned) return;

  const relatedTarget = (e as MouseEvent).relatedTarget as Element | null;

  // Don't dismiss if moving to the popover itself
  if (relatedTarget?.closest(`#${POPOVER_ID}`)) return;
  // Don't dismiss if moving to another cr-term (new hover will handle it)
  if (relatedTarget?.closest('.cr-term')) return;

  if (hoverTimeout) {
    clearTimeout(hoverTimeout);
    hoverTimeout = null;
  }

  // Small delay before dismissing to allow moving to popover
  setTimeout(() => {
    if (!isPinned && !document.querySelector(`#${POPOVER_ID}:hover`)) {
      dismissPopover();
    }
  }, 100);
}

function handleClick(e: Event): void {
  const target = (e.target as Element);

  // Click on a term — pin the popover
  const termEl = target.closest('.cr-term');
  if (termEl) {
    e.preventDefault();
    const termId = termEl.getAttribute('data-term-id');
    if (!termId) return;

    if (hoverTimeout) clearTimeout(hoverTimeout);

    // If clicking the same term that's pinned, dismiss
    if (termId === currentTermId && isPinned) {
      dismissPopover();
      return;
    }

    const content = readTermData(termEl as HTMLElement);
    if (!content) return;
    showPopover(content, termEl as HTMLElement, true);
    currentTermId = termId;
    return;
  }

  // Click on "Learn more" button
  if (target.closest('.cr-popover-learn-more')) {
    return; // Let the link handle it
  }

  // Click on close button
  if (target.closest('.cr-popover-close')) {
    dismissPopover();
    return;
  }

  // Click outside popover — dismiss if pinned
  if (!target.closest(`#${POPOVER_ID}`) && isPinned) {
    dismissPopover();
  }
}

function handleKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && currentPopover) {
    dismissPopover();
  }
}

function showPopover(content: PopoverContent, anchor: HTMLElement, pinned: boolean): void {
  dismissPopover();
  isPinned = pinned;

  const popover = document.createElement('div');
  popover.id = POPOVER_ID;
  popover.className = 'cr-popover';

  // Build popover HTML
  const expansionHtml = content.expansion
    ? `<span class="cr-popover-expansion">(${content.expansion})</span>`
    : '';

  const resourcesHtml = content.resources.length > 0
    ? `<div class="cr-popover-resources">
        <div class="cr-popover-resources-title">Resources</div>
        ${content.resources.map(r =>
          `<a href="${escapeHtml(r.url)}" class="cr-popover-link" target="_blank" rel="noopener noreferrer">📖 ${escapeHtml(r.title)}</a>`
        ).join('')}
      </div>`
    : '';

  popover.innerHTML = `
    <div class="cr-popover-header">
      <span class="cr-popover-term">${escapeHtml(content.term)} ${expansionHtml}</span>
      <button class="cr-popover-close" title="Close">×</button>
    </div>
    <div class="cr-popover-body">
      <p class="cr-popover-definition">${escapeHtml(content.definition)}</p>
      <p class="cr-popover-bridge">💡 ${escapeHtml(content.bridgeSentence)}</p>
      ${resourcesHtml}
    </div>
    <div class="cr-popover-footer">
      <button class="cr-popover-dismiss cr-popover-close">Got it</button>
      ${content.resources.length > 0
        ? `<a href="${escapeHtml(content.resources[0].url)}" class="cr-popover-learn-more" target="_blank" rel="noopener noreferrer">Learn more →</a>`
        : ''}
    </div>
  `;

  document.body.appendChild(popover);
  currentPopover = popover;

  // Position the popover
  positionPopover(popover, anchor);

  // Keep popover alive when hovering over it
  popover.addEventListener('mouseover', () => {
    if (hoverTimeout) clearTimeout(hoverTimeout);
  });
  popover.addEventListener('mouseout', (e) => {
    if (isPinned) return;
    const related = (e as MouseEvent).relatedTarget as Element | null;
    if (related?.closest('.cr-term') || related?.closest(`#${POPOVER_ID}`)) return;
    setTimeout(() => {
      if (!isPinned && !popover.matches(':hover')) {
        dismissPopover();
      }
    }, 100);
  });
}

function positionPopover(popover: HTMLElement, anchor: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const popoverHeight = 300; // estimate

  // Default: show below the term
  let top = rect.bottom + window.scrollY + 8;
  let showAbove = false;

  // If not enough room below, show above
  if (rect.bottom + popoverHeight > viewportHeight) {
    top = rect.top + window.scrollY - popoverHeight - 8;
    showAbove = true;
  }

  // Horizontal: align left with term, but keep on screen
  let left = rect.left + window.scrollX;
  const popoverWidth = 380;
  if (left + popoverWidth > window.innerWidth) {
    left = window.innerWidth - popoverWidth - 16;
  }
  if (left < 8) left = 8;

  popover.style.position = 'absolute';
  popover.style.top = `${top}px`;
  popover.style.left = `${left}px`;
  popover.style.zIndex = '2147483647';

  // After rendering, adjust if we estimated wrong
  requestAnimationFrame(() => {
    const actualHeight = popover.offsetHeight;
    if (showAbove) {
      popover.style.top = `${rect.top + window.scrollY - actualHeight - 8}px`;
    }
  });
}

function dismissPopover(): void {
  if (currentPopover) {
    currentPopover.remove();
    currentPopover = null;
  }
  currentTermId = null;
  isPinned = false;
  if (hoverTimeout) {
    clearTimeout(hoverTimeout);
    hoverTimeout = null;
  }
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
