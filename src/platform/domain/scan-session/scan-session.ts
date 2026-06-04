/**
 * ScanSession aggregate — state machine with invariant enforcement.
 * Pure TypeScript — no browser APIs.
 */

import type {
  ScanState,
  DomainClassification,
  DetectedTerm,
  ScanErrorType,
} from './scan-states.js';

export class ScanSession {
  private _state: ScanState;

  constructor(state?: ScanState) {
    this._state = state ?? { kind: 'idle' };
  }

  get state(): ScanState {
    return this._state;
  }

  /** Idle -> Classifying */
  startClassification(pageUrl: string): void {
    if (this._state.kind !== 'idle') {
      throw new Error(
        `Cannot start classification from state '${this._state.kind}' — must be 'idle'`
      );
    }
    this._state = { kind: 'classifying', pageUrl };
  }

  /** Classifying -> Scanning */
  completeClassification(domainContext: DomainClassification): void {
    if (this._state.kind !== 'classifying') {
      throw new Error(
        `Cannot complete classification from state '${this._state.kind}' — must be 'classifying'`
      );
    }
    this._state = {
      kind: 'scanning',
      pageUrl: this._state.pageUrl,
      domainContext,
      definedTerms: [],
      previouslyDefined: [],
      scannedChunkIds: [],
      pendingChunkId: null,
      termCount: 0,
    };
  }

  /** Scanning: set pending chunk (only one at a time) */
  startChunkScan(chunkId: string): void {
    if (this._state.kind !== 'scanning') {
      throw new Error(
        `Cannot start chunk scan from state '${this._state.kind}' — must be 'scanning'`
      );
    }
    if (this._state.pendingChunkId !== null) {
      throw new Error(
        `Cannot start chunk '${chunkId}' — chunk '${this._state.pendingChunkId}' is already in-flight`
      );
    }
    this._state = { ...this._state, pendingChunkId: chunkId };
  }

  /** Scanning: complete chunk, add terms (deduplicating) */
  completeChunkScan(terms: DetectedTerm[]): void {
    if (this._state.kind !== 'scanning') {
      throw new Error(
        `Cannot complete chunk scan from state '${this._state.kind}' — must be 'scanning'`
      );
    }
    if (this._state.pendingChunkId === null) {
      throw new Error('Cannot complete chunk scan — no chunk is pending');
    }

    const newTerms: DetectedTerm[] = [];
    const newPreviouslyDefined = [...this._state.previouslyDefined];

    for (const term of terms) {
      const key = term.term.toLowerCase();
      if (newPreviouslyDefined.includes(key)) continue;
      newTerms.push(term);
      newPreviouslyDefined.push(key);
    }

    this._state = {
      ...this._state,
      definedTerms: [...this._state.definedTerms, ...newTerms],
      previouslyDefined: newPreviouslyDefined,
      scannedChunkIds: [
        ...this._state.scannedChunkIds,
        this._state.pendingChunkId,
      ],
      pendingChunkId: null,
      termCount: this._state.termCount + newTerms.length,
    };
  }

  /** Scanning -> Complete */
  markComplete(): void {
    if (this._state.kind !== 'scanning') {
      throw new Error(
        `Cannot mark complete from state '${this._state.kind}' — must be 'scanning'`
      );
    }
    if (this._state.pendingChunkId !== null) {
      throw new Error(
        'Cannot mark complete — a chunk scan is still in-flight'
      );
    }
    this._state = {
      kind: 'complete',
      pageUrl: this._state.pageUrl,
      domainContext: this._state.domainContext,
      definedTerms: this._state.definedTerms,
      termCount: this._state.termCount,
    };
  }

  /** Any state -> Error */
  setError(errorType: ScanErrorType, message: string): void {
    const pageUrl =
      this._state.kind !== 'idle' ? this._state.pageUrl : '';
    this._state = {
      kind: 'error',
      pageUrl,
      errorType,
      message,
      recoverable: errorType !== 'auth',
    };
  }

  /** Any state -> Idle */
  clearSession(): void {
    this._state = { kind: 'idle' };
  }
}
