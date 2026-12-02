import { describe, expect, it } from 'vitest';
import { formatList, intlLocale } from './intl-locale';

describe('intlLocale', () => {
  it('maps app codes that are not BCP 47 tags', () => {
    expect(intlLocale('jp')).toBe('ja');
    expect(intlLocale('kh')).toBe('km');
  });

  it('keeps valid tags and falls back to English otherwise', () => {
    expect(intlLocale('zh-TW')).toBe('zh-TW');
    expect(intlLocale('de')).toBe('de');
    expect(intlLocale('akk')).toBe('en');
    expect(intlLocale('not a tag')).toBe('en');
  });
});

describe('formatList', () => {
  const items = ['Alice $500', 'Bob $520', 'Carol $480'];

  it('joins items with the language\'s own conjunction when Intl knows it', () => {
    expect(formatList('en', items)).toBe('Alice $500, Bob $520, and Carol $480');
    expect(formatList('de', items)).toBe('Alice $500, Bob $520 und Carol $480');
    expect(formatList('jp', items)).toBe('Alice $500、Bob $520、Carol $480');
  });

  it('uses commas without an English conjunction for languages Intl lacks', () => {
    expect(formatList('akk', items)).toBe('Alice $500, Bob $520, Carol $480');
    expect(formatList('akk', items)).not.toContain(' and ');
  });

  it('handles one item and none', () => {
    expect(formatList('en', ['Alice $500'])).toBe('Alice $500');
    expect(formatList('akk', [])).toBe('');
  });
});

