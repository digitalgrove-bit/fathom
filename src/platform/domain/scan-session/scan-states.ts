/**
 * Typed state union for ScanSession.
 * Each state is a distinct interface with guaranteed fields.
 * Pure TypeScript — no browser APIs.
 */

// --- Supporting types ---

export interface DomainClassification {
  domain: string;
  audienceLevel: string;
  keyThemes: string[];
}

export interface DetectedTerm {
  term: string;
  termId: string;
  expansion?: string;
  definition: string;
  inContext: string;
  resources: { title: string; url: string }[];
}

export type ScanErrorType = 'auth' | 'quota' | 'network' | 'timeout';

// --- State interfaces ---

export interface IdleScan {
  kind: 'idle';
}

export interface ClassifyingScan {
  kind: 'classifying';
  pageUrl: string;
}

export interface ScanningScan {
  kind: 'scanning';
  pageUrl: string;
  domainContext: DomainClassification;
  definedTerms: DetectedTerm[];
  previouslyDefined: string[];
  scannedChunkIds: string[];
  pendingChunkId: string | null;
  termCount: number;
}

export interface CompleteScan {
  kind: 'complete';
  pageUrl: string;
  domainContext: DomainClassification;
  definedTerms: DetectedTerm[];
  termCount: number;
}

export interface ErrorScan {
  kind: 'error';
  pageUrl: string;
  errorType: ScanErrorType;
  message: string;
  recoverable: boolean;
}

export type ScanState =
  | IdleScan
  | ClassifyingScan
  | ScanningScan
  | CompleteScan
  | ErrorScan;
