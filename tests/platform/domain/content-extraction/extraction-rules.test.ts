import { describe, it, expect } from 'vitest';
import {
  estimateTokens,
  isSkipZone,
  isSkipContent,
  isParagraphBoundary,
  truncateToTokenCap,
  isHeadingTag,
  SKELETON_TOKEN_CAP,
  CHUNK_TOKEN_CAP,
} from '../../../../src/platform/domain/content-extraction/extraction-rules';

describe('estimateTokens', () => {
  it('returns 0 for empty string', () => {
    expect(estimateTokens('')).toBe(0);
  });

  it('estimates tokens as words * 1.3 rounded up', () => {
    // 10 words * 1.3 = 13
    expect(estimateTokens('one two three four five six seven eight nine ten')).toBe(13);
  });

  it('handles whitespace-only string', () => {
    expect(estimateTokens('   \n\t  ')).toBe(0);
  });

  it('handles single word', () => {
    // 1 * 1.3 = 1.3 → ceil = 2
    expect(estimateTokens('hello')).toBe(2);
  });
});

describe('isSkipZone', () => {
  it('returns true for nav', () => {
    expect(isSkipZone('NAV')).toBe(true);
  });

  it('returns true for footer', () => {
    expect(isSkipZone('FOOTER')).toBe(true);
  });

  it('returns true for aside', () => {
    expect(isSkipZone('ASIDE')).toBe(true);
  });

  it('returns true for script', () => {
    expect(isSkipZone('SCRIPT')).toBe(true);
  });

  it('is case-insensitive', () => {
    expect(isSkipZone('nav')).toBe(true);
    expect(isSkipZone('Footer')).toBe(true);
  });

  it('returns false for paragraph', () => {
    expect(isSkipZone('P')).toBe(false);
  });

  it('returns false for div', () => {
    expect(isSkipZone('DIV')).toBe(false);
  });

  it('returns false for article', () => {
    expect(isSkipZone('ARTICLE')).toBe(false);
  });
});

describe('isSkipContent', () => {
  it('returns true for code', () => {
    expect(isSkipContent('CODE')).toBe(true);
  });

  it('returns true for pre', () => {
    expect(isSkipContent('PRE')).toBe(true);
  });

  it('returns false for paragraph', () => {
    expect(isSkipContent('P')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isSkipContent('code')).toBe(true);
    expect(isSkipContent('Pre')).toBe(true);
  });
});

describe('isParagraphBoundary', () => {
  it('returns true for p', () => {
    expect(isParagraphBoundary('P')).toBe(true);
  });

  it('returns true for list item', () => {
    expect(isParagraphBoundary('LI')).toBe(true);
  });

  it('returns true for h1 through h6', () => {
    expect(isParagraphBoundary('H1')).toBe(true);
    expect(isParagraphBoundary('H3')).toBe(true);
    expect(isParagraphBoundary('H6')).toBe(true);
  });

  it('returns true for blockquote', () => {
    expect(isParagraphBoundary('BLOCKQUOTE')).toBe(true);
  });

  it('returns false for span', () => {
    expect(isParagraphBoundary('SPAN')).toBe(false);
  });

  it('returns false for div', () => {
    expect(isParagraphBoundary('DIV')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isParagraphBoundary('p')).toBe(true);
    expect(isParagraphBoundary('Li')).toBe(true);
  });
});

describe('truncateToTokenCap', () => {
  it('returns text unchanged when under cap', () => {
    const short = 'hello world';
    expect(truncateToTokenCap(short, 100)).toBe(short);
  });

  it('truncates text exceeding the cap at word boundary', () => {
    // 20 words * 1.3 = 26 tokens. Cap at 13 → ~10 words
    const words = Array.from({ length: 20 }, (_, i) => `word${i}`);
    const text = words.join(' ');
    const result = truncateToTokenCap(text, 13);
    const resultWordCount = result.split(/\s+/).length;
    expect(resultWordCount).toBe(10);
  });

  it('does not split mid-word', () => {
    const text = 'supercalifragilistic expialidocious something another word';
    const result = truncateToTokenCap(text, 4); // ~3 words
    // Result should contain only whole words from the original text
    const resultWords = result.split(' ');
    const originalWords = text.split(' ');
    resultWords.forEach(word => {
      expect(originalWords).toContain(word);
    });
    // Should be fewer words than original (it was truncated)
    expect(resultWords.length).toBeLessThan(originalWords.length);
  });

  it('handles empty string', () => {
    expect(truncateToTokenCap('', 100)).toBe('');
  });
});

describe('isHeadingTag', () => {
  it('returns true for h1 through h4', () => {
    expect(isHeadingTag('H1')).toBe(true);
    expect(isHeadingTag('H2')).toBe(true);
    expect(isHeadingTag('H3')).toBe(true);
    expect(isHeadingTag('H4')).toBe(true);
  });

  it('returns false for h5 and h6', () => {
    expect(isHeadingTag('H5')).toBe(false);
    expect(isHeadingTag('H6')).toBe(false);
  });

  it('returns false for non-heading tags', () => {
    expect(isHeadingTag('P')).toBe(false);
    expect(isHeadingTag('DIV')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isHeadingTag('h1')).toBe(true);
    expect(isHeadingTag('h4')).toBe(true);
  });
});

describe('constants', () => {
  it('SKELETON_TOKEN_CAP is 500', () => {
    expect(SKELETON_TOKEN_CAP).toBe(500);
  });

  it('CHUNK_TOKEN_CAP is 1500', () => {
    expect(CHUNK_TOKEN_CAP).toBe(1500);
  });
});
