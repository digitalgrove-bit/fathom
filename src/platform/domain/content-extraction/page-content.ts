/**
 * Value objects for content extraction.
 * Pure data — no DOM, no I/O.
 */

export interface PageSkeleton {
  title: string;
  url: string;
  headings: string[];
  introText: string;
  metaDescription: string;
}

export interface ContentChunk {
  text: string;
  paragraphIndex: number;
  estimatedTokens: number;
  elementRefs: Element[];
}
