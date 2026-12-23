import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, preferredLocale, type Locale } from "./config";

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
