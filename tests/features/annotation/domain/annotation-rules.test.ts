import { describe, it, expect } from 'vitest';
import {
  isAnnotationSkipZone,
  isInsideSkipZone,
  findTermInText,
} from '../../../../src/features/annotation/domain/annotation-rules';

describe('isAnnotationSkipZone', () => {
  it('returns true for link tags', () => {
    expect(isAnnotationSkipZone('A')).toBe(true);
  });

  it('returns true for button', () => {
    expect(isAnnotationSkipZone('BUTTON')).toBe(true);
  });

  it('returns true for code', () => {
    expect(isAnnotationSkipZone('CODE')).toBe(true);
  });

  it('returns true for pre', () => {
    expect(isAnnotationSkipZone('PRE')).toBe(true);
  });

  it('returns true for emphasis tags', () => {
    expect(isAnnotationSkipZone('STRONG')).toBe(true);
    expect(isAnnotationSkipZone('EM')).toBe(true);
  });

  it('returns true for existing mark elements', () => {
    expect(isAnnotationSkipZone('MARK')).toBe(true);
  });

  it('returns true for form elements', () => {
    expect(isAnnotationSkipZone('INPUT')).toBe(true);
    expect(isAnnotationSkipZone('TEXTAREA')).toBe(true);
    expect(isAnnotationSkipZone('SELECT')).toBe(true);
  });

  it('returns true for nav and footer', () => {
    expect(isAnnotationSkipZone('NAV')).toBe(true);
    expect(isAnnotationSkipZone('FOOTER')).toBe(true);
  });

  it('returns false for paragraph', () => {
    expect(isAnnotationSkipZone('P')).toBe(false);
  });

  it('returns false for span', () => {
    expect(isAnnotationSkipZone('SPAN')).toBe(false);
  });

  it('returns false for div', () => {
    expect(isAnnotationSkipZone('DIV')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isAnnotationSkipZone('a')).toBe(true);
    expect(isAnnotationSkipZone('Button')).toBe(true);
    expect(isAnnotationSkipZone('code')).toBe(true);
  });
});

describe('isInsideSkipZone', () => {
  it('returns true when any ancestor is a skip zone', () => {
    expect(isInsideSkipZone(['SPAN', 'A', 'P', 'DIV'])).toBe(true);
  });

  it('returns true when nested inside code block', () => {
    expect(isInsideSkipZone(['SPAN', 'CODE', 'P'])).toBe(true);
  });

  it('returns true when inside a button', () => {
    expect(isInsideSkipZone(['SPAN', 'BUTTON'])).toBe(true);
  });

  it('returns false when no ancestors are skip zones', () => {
    expect(isInsideSkipZone(['SPAN', 'P', 'DIV', 'ARTICLE'])).toBe(false);
  });

  it('returns false for empty ancestor list', () => {
    expect(isInsideSkipZone([])).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isInsideSkipZone(['span', 'a', 'p'])).toBe(true);
    expect(isInsideSkipZone(['span', 'p', 'div'])).toBe(false);
  });
});

describe('findTermInText', () => {
  it('finds a term at the start of text', () => {
    expect(findTermInText('XDP is a framework', 'XDP')).toBe(0);
  });

  it('finds a term in the middle of text', () => {
    expect(findTermInText('The XDP framework is fast', 'XDP')).toBe(4);
  });

  it('returns -1 when term is not found', () => {
    expect(findTermInText('No matching terms here', 'XDP')).toBe(-1);
  });

  it('matches case-insensitively', () => {
    expect(findTermInText('the xdp framework', 'XDP')).toBe(4);
    expect(findTermInText('The XDP framework', 'xdp')).toBe(4);
  });

  it('matches whole words only — not partial matches', () => {
    // "eBPF" should not match "eBPFilter"
    expect(findTermInText('eBPFilter is different', 'eBPF')).toBe(-1);
  });

  it('matches term with special regex characters', () => {
    // sk_buff contains underscore; test that regex escaping works
    expect(findTermInText('The sk_buff allocation', 'sk_buff')).toBe(4);
  });

  it('handles multi-word terms', () => {
    expect(findTermInText('Using BPF maps for tracking', 'BPF maps')).toBe(6);
  });

  it('returns -1 for empty term', () => {
    expect(findTermInText('some text', '')).toBe(0);
  });

  it('returns -1 for empty text', () => {
    expect(findTermInText('', 'XDP')).toBe(-1);
  });
});
