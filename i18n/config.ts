export const locales = ["en", "hi"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

export function preferredLocale(header: string | null): Locale | null {
  let selected: Locale | null = null;
  let best = 0;
  for (const entry of header?.split(',') ?? []) {
    const [tag, ...params] = entry.trim().toLowerCase().split(/\s*;\s*/);
    const language = tag.split('-')[0];
    if (language !== 'hi' && language !== 'en') continue;
    const quality = params.find(param => param.startsWith('q='));
    const weight = quality ? Number(quality.slice(2)) : 1;
    if (weight > best && weight <= 1) {
      selected = language;
      best = weight;
    }
  }
  return selected;
}
