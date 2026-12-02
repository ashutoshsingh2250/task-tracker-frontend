import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("Scaffold");

  return (
    <main className="px-6 py-8">
      <h1 className="font-display text-title font-bold tracking-display">{t("heading")}</h1>
      <p className="mt-2 max-w-[75ch] text-body text-ink-muted">{t("body")}</p>
    </main>
  );
}
