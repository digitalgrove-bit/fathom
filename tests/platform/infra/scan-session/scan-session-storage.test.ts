import { describe, it, expect } from 'vitest';
import { ScanSession } from '../../../../src/platform/domain/scan-session/scan-session.js';
import {
  serialize,
  deserialize,
} from '../../../../src/platform/infra/scan-session/scan-session-storage.js';
import type {
  DomainClassification,
  DetectedTerm,
} from '../../../../src/platform/domain/scan-session/scan-states.js';

const domainContext: DomainClassification = {
  domain: 'Linux kernel networking',
  audienceLevel: 'intermediate-advanced',
  keyThemes: ['kernel bypass', 'packet processing'],
};

function makeTerm(term: string): DetectedTerm {
  return {
    term,
    termId: term.toLowerCase().replace(/\s+/g, '-'),
    definition: `Definition of ${term}`,
    inContext: `In this article, ${term} is used...`,
    resources: [{ title: 'Docs', url: 'https://example.com' }],
  };
}

describe('scan-session-storage serialization', () => {
  it('roundtrips idle state', () => {
    const session = new ScanSession();
    const json = serialize(session);
    const restored = deserialize(json);
    expect(restored.state).toEqual({ kind: 'idle' });
  });

  it('roundtrips classifying state', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');

    const restored = deserialize(serialize(session));
    expect(restored.state).toEqual({
      kind: 'classifying',
      pageUrl: 'https://example.com',
    });
  });

  it('roundtrips scanning state with terms', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);
    session.startChunkScan('chunk-1');
    session.completeChunkScan([makeTerm('XDP'), makeTerm('eBPF')]);

    const restored = deserialize(serialize(session));
    expect(restored.state.kind).toBe('scanning');
    if (restored.state.kind === 'scanning') {
      expect(restored.state.domainContext).toEqual(domainContext);
      expect(restored.state.definedTerms).toHaveLength(2);
      expect(restored.state.previouslyDefined).toEqual(['xdp', 'ebpf']);
      expect(restored.state.scannedChunkIds).toEqual(['chunk-1']);
      expect(restored.state.pendingChunkId).toBeNull();
      expect(restored.state.termCount).toBe(2);
    }
  });

  it('roundtrips complete state', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);
    session.startChunkScan('chunk-1');
    session.completeChunkScan([makeTerm('XDP')]);
    session.markComplete();

    const restored = deserialize(serialize(session));
    expect(restored.state.kind).toBe('complete');
    if (restored.state.kind === 'complete') {
      expect(restored.state.termCount).toBe(1);
      expect(restored.state.definedTerms[0].term).toBe('XDP');
    }
  });

  it('roundtrips error state', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.setError('quota', 'Rate limited');

    const restored = deserialize(serialize(session));
    expect(restored.state.kind).toBe('error');
    if (restored.state.kind === 'error') {
      expect(restored.state.errorType).toBe('quota');
      expect(restored.state.message).toBe('Rate limited');
      expect(restored.state.recoverable).toBe(true);
    }
  });

  it('deserialized session can continue transitions', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);

    const restored = deserialize(serialize(session));
    // Should be able to continue from scanning state
    restored.startChunkScan('chunk-1');
    restored.completeChunkScan([makeTerm('gRPC')]);

    if (restored.state.kind === 'scanning') {
      expect(restored.state.termCount).toBe(1);
      expect(restored.state.definedTerms[0].term).toBe('gRPC');
    }
  });

  it('preserves term resources through roundtrip', () => {
    const session = new ScanSession();
    session.startClassification('https://example.com');
    session.completeClassification(domainContext);
    session.startChunkScan('chunk-1');
    session.completeChunkScan([makeTerm('XDP')]);

    const restored = deserialize(serialize(session));
    if (restored.state.kind === 'scanning') {
      expect(restored.state.definedTerms[0].resources).toEqual([
        { title: 'Docs', url: 'https://example.com' },
      ]);
    }
  });
});
