import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

import { preferredLocale } from '../../i18n/config';

it('respects regional tags, language weights and exclusions', () => {
  expect(preferredLocale('en-US;q=0.3, hi-IN;q=0.9')).toBe('hi');
  expect(preferredLocale('hi;q=0, en-GB')).toBe('en');
  expect(preferredLocale('hif, fr, en;q=0')).toBeNull();
});

type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      entries.set(path, value);
    } else {
      for (const [nestedPath, nestedValue] of flatten(value, path)) {
        entries.set(nestedPath, nestedValue);
      }
    }
  }
  return entries;
}

describe("message files", () => {
  const english = flatten(en);
  const hindi = flatten(hi);

  it("have the same keys in English and Hindi", () => {
    expect([...hindi.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it('preserves message parameters in Hindi', () => {
    const names = (text: string) => [...new Set(Array.from(text.matchAll(/\{(\w+)(?=[},])/g), match => match[1]))].sort();
    for (const [path, value] of english) expect(names(hindi.get(path) ?? ''), path).toEqual(names(value));
  });

  it("have no empty strings", () => {
    for (const [path, value] of [...english, ...hindi]) {
      expect(value.trim(), path).not.toBe("");
    }
  });
});

it('keeps Hindi text intact in the Today workspace', () => {
  for (const label of Object.values(hi.Today)) {
    expect(label).not.toMatch(/\?{3,}|\uFFFD/);
  }
});
