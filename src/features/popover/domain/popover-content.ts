/**
 * PopoverContent value object — what the popover displays.
 */

import type { DetectedTerm } from '../../../platform/domain/scan-session/scan-states.js';

export interface PopoverContent {
  term: string;
  expansion: string | null;
  definition: string;
  bridgeSentence: string;
  resources: { title: string; url: string }[];
}

export function toPopoverContent(term: DetectedTerm): PopoverContent {
  return {
    term: term.term,
    expansion: term.expansion ?? null,
    definition: term.definition,
    bridgeSentence: term.inContext,
    resources: term.resources,
  };
}
