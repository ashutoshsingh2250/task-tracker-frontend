import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import hi from '../../messages/hi.json';

function stringEntries(value: Record<string, unknown>, prefix = ''): Array<[string, string]> {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'string') return [[path, child]];
    if (child && typeof child === 'object' && !Array.isArray(child)) return stringEntries(child as Record<string, unknown>, path);
    return [];
  });
}

function variables(value: string) {
  return [...value.matchAll(/\{([\w.]+)(?:,[^}]*)?\}/g)].map((match) => match[1]).sort();
}

describe('English and Hindi messages', () => {
  it('keep the same keys and ICU variables', () => {
    const english = new Map(stringEntries(en));
    const hindi = new Map(stringEntries(hi));
    expect([...hindi.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [key, value] of english) expect(variables(hindi.get(key) ?? '')).toEqual(variables(value));
  });

  it('contains valid Hindi text without replacement or mojibake characters', () => {
    expect(hi.Navigation.language).toMatch(/[\u0900-\u097f]/);
    for (const [, value] of stringEntries(hi)) {
      expect(value).not.toContain('\ufffd');
      expect(value).not.toContain('\u00e0\u00a4');
    }
  });
});
