import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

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

  it("have no empty strings", () => {
    for (const [path, value] of [...english, ...hindi]) {
      expect(value.trim(), path).not.toBe("");
    }
  });
});
