import { describe, it, expect } from 'vitest';
import {
  autocompleteTokens,
  exactPhoneModel,
  normalizeSearch,
} from './search-index';
describe('Indexed bilingual search normalization', () => {
  it('recognizes common power bank search spellings', () => {
    for (const query of [
      'powerbank',
      'power-bank',
      'باور بانك',
      'بور بانك',
      'بنك طاقة',
    ])
      expect(autocompleteTokens(query)).toBe('power & bank:*');
  });
  it('searches for the colloquial Arabic spelling of watch', () => {
    expect(autocompleteTokens('ساعه')).toBe(autocompleteTokens('ساعة'));
    expect(autocompleteTokens('ساعه ابل')).toBe(autocompleteTokens('ساعة ابل'));
  });
  it('keeps base, e, and Pro Max searches distinct and leaves accessories alone', () => {
    expect(exactPhoneModel('iPhone 17 256GB')).toBe('17');
    expect(exactPhoneModel('iphone17e')).toBe('17e');
    expect(exactPhoneModel('آيفون ١٧ برو ماكس ٢٥٦ جيجا')).toBe('17 pro max');
    expect(exactPhoneModel('iPhone 17 case')).toBeNull();
  });
  it('prefix matches the last word and removes query operators', () => {
    expect(autocompleteTokens('iphone 1')).toBe('iphone & 1:*');
    expect(autocompleteTokens('tv | !:*')).toBe('tv:*');
    expect(autocompleteTokens('تيليفيزون')).toBe('tv:*');
    expect(autocompleteTokens('   ')).toBe('');
  });
  it('matches Arabic and English phone attributes without generating product titles', () => {
    expect(normalizeSearch('آيفون ١٦ برو ماكس ٢٥٦ جيجابايت مجدد')).toBe(
      normalizeSearch('iPhone 16 Pro Max 256GB refurbished'),
    );
    expect(normalizeSearch('ايفون وردي')).toBe(normalizeSearch('iPhone Pink'));
  });
  it('keeps unrecognized words searchable and removes operator punctuation', () => {
    expect(normalizeSearch('LG washing-machine "new"')).toBe(
      'lg washing machine new',
    );
  });
});
