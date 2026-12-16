import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, type Locale } from "./config";

function preferredLocale(header: string | null): Locale | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase() ?? "";
    if (tag.startsWith("hi")) return "hi";
    if (tag.startsWith("en")) return "en";
  }
  return null;
}

export default getRequestConfig(async () => {
  const stored = (await cookies()).get("task-tracker-locale")?.value;
  const locale: Locale = stored === "en" || stored === "hi"
    ? stored
    : preferredLocale((await headers()).get("accept-language")) ?? defaultLocale;

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
