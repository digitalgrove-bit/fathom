import { describe, it, expect } from 'vitest';
import { ScanSession } from '../../../../src/platform/domain/scan-session/scan-session.js';
import type {
  DomainClassification,
  DetectedTerm,
} from '../../../../src/platform/domain/scan-session/scan-states.js';

const domainContext: DomainClassification = {
  domain: 'Linux kernel networking',
  audienceLevel: 'intermediate-advanced',
  keyThemes: ['kernel bypass', 'packet processing'],
};

function makeTerm(term: string, id?: string): DetectedTerm {
  return {
    term,
    termId: id ?? term.toLowerCase().replace(/\s+/g, '-'),
    definition: `Definition of ${term}`,
    inContext: `In this article, ${term} is used...`,
    resources: [],
  };
}

describe('ScanSession', () => {
  // --- Creation ---
  it('starts in idle state', () => {
    const session = new ScanSession();
    expect(session.state.kind).toBe('idle');
  });

  // --- Happy path: full lifecycle ---
  it('transitions through full lifecycle: idle -> classifying -> scanning -> complete', () => {
    const session = new ScanSession();

    session.startClassification('https://example.com');
    expect(session.state.kind).toBe('classifying');
    expect(session.state).toHaveProperty('pageUrl', 'https://example.com');

    session.completeClassification(domainContext);
    expect(session.state.kind).toBe('scanning');
    if (session.state.kind === 'scanning') {
      expect(session.state.domainContext).toEqual(domainContext);
      expect(session.state.definedTerms).toEqual([]);
      expect(session.state.previouslyDefined).toEqual([]);
      expect(session.state.pendingChunkId).toBeNull();
      expect(session.state.termCount).toBe(0);
    }

    session.startChunkScan('chunk-1');
    if (session.state.kind === 'scanning') {
      expect(session.state.pendingChunkId).toBe('chunk-1');
    }

    const terms = [makeTerm('XDP'), makeTerm('eBPF')];
    session.completeChunkScan(terms);
    if (session.state.kind === 'scanning') {
      expect(session.state.definedTerms).toHaveLength(2);
      expect(session.state.previouslyDefined).toEqual(['xdp', 'ebpf']);
      expect(session.state.scannedChunkIds).toEqual(['chunk-1']);
      expect(session.state.pendingChunkId).toBeNull();
      expect(session.state.termCount).toBe(2);
    }

    session.markComplete();
    expect(session.state.kind).toBe('complete');
    if (session.state.kind === 'complete') {
      expect(session.state.termCount).toBe(2);
      expect(session.state.definedTerms).toHaveLength(2);
    }
  });

  // --- startClassification guards ---
  it('throws when startClassification called from non-idle state', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    expect(() => session.startClassification('https://other.com')).toThrow(
      /must be 'idle'/
    );
  });

  // --- completeClassification guards ---
  it('throws when completeClassification called from non-classifying state', () => {
    const session = new ScanSession();
    expect(() => session.completeClassification(domainContext)).toThrow(
      /must be 'classifying'/
    );
  });

  // --- startChunkScan guards ---
  it('throws when startChunkScan called from non-scanning state', () => {
    const session = new ScanSession();
    expect(() => session.startChunkScan('chunk-1')).toThrow(
      /must be 'scanning'/
    );
  });

  it('throws when startChunkScan called with pending chunk already in-flight', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);
    session.startChunkScan('chunk-1');

    expect(() => session.startChunkScan('chunk-2')).toThrow(
      /already in-flight/
    );
  });

  // --- completeChunkScan guards ---
  it('throws when completeChunkScan called with no pending chunk', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);

    expect(() => session.completeChunkScan([])).toThrow(/no chunk is pending/);
  });

  // --- Deduplication ---
  it('silently skips duplicate terms based on case-insensitive term text', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);

    session.startChunkScan('chunk-1');
    session.completeChunkScan([makeTerm('XDP'), makeTerm('eBPF')]);

    session.startChunkScan('chunk-2');
    session.completeChunkScan([
      makeTerm('xdp', 'xdp-2'),    // duplicate (case-insensitive)
      makeTerm('gRPC'),              // new
    ]);

    if (session.state.kind === 'scanning') {
      expect(session.state.definedTerms).toHaveLength(3);
      expect(session.state.previouslyDefined).toEqual(['xdp', 'ebpf', 'grpc']);
      expect(session.state.termCount).toBe(3);
    }
  });

  it('deduplicates within a single chunk', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);

    session.startChunkScan('chunk-1');
    session.completeChunkScan([
      makeTerm('XDP', 'xdp-1'),
      makeTerm('XDP', 'xdp-2'),
    ]);

    if (session.state.kind === 'scanning') {
      expect(session.state.definedTerms).toHaveLength(1);
      expect(session.state.termCount).toBe(1);
    }
  });

  // --- markComplete guards ---
  it('throws when markComplete called from non-scanning state', () => {
    const session = new ScanSession();
    expect(() => session.markComplete()).toThrow(/must be 'scanning'/);
  });

  it('throws when markComplete called with pending chunk', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);
    session.startChunkScan('chunk-1');

    expect(() => session.markComplete()).toThrow(/still in-flight/);
  });

  // --- setError ---
  it('transitions to error from any state', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);

    session.setError('network', 'Connection refused');
    expect(session.state.kind).toBe('error');
    if (session.state.kind === 'error') {
      expect(session.state.errorType).toBe('network');
      expect(session.state.message).toBe('Connection refused');
      expect(session.state.recoverable).toBe(true);
      expect(session.state.pageUrl).toBe('https://example.com');
    }
  });

  it('sets recoverable=false for auth errors', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.setError('auth', 'Invalid API key');

    if (session.state.kind === 'error') {
      expect(session.state.recoverable).toBe(false);
    }
  });

  it('handles setError from idle (no pageUrl)', () => {
    const session = new ScanSession();
    session.setError('network', 'Offline');
    if (session.state.kind === 'error') {
      expect(session.state.pageUrl).toBe('');
    }
  });

  // --- clearSession ---
  it('resets to idle from any state', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);
    session.startChunkScan('chunk-1');

    session.clearSession();
    expect(session.state.kind).toBe('idle');
  });

  // --- Constructor with initial state ---
  it('accepts initial state in constructor', () => {
    const session = new ScanSession({
      kind: 'scanning',
      pageUrl: 'https://example.com',
      domainContext,
      definedTerms: [],
      previouslyDefined: ['xdp'],
      scannedChunkIds: ['chunk-1'],
      pendingChunkId: null,
      termCount: 0,
    });

    expect(session.state.kind).toBe('scanning');
    if (session.state.kind === 'scanning') {
      expect(session.state.previouslyDefined).toEqual(['xdp']);
    }
  });
});
