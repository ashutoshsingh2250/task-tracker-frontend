import type { Metadata } from "next";
import { Instrument_Sans, Noto_Sans_Devanagari, Schibsted_Grotesk } from "next/font/google";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { AppProviders } from "../components/app-providers";
import { themeInitScript } from "../lib/theme";
import "./globals.css";

const displayFont = Schibsted_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-schibsted",
});

const bodyFont = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-instrument",
});

const devanagariFont = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");

  return {
    title: t("name"),
    description: t("description"),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${displayFont.variable} ${bodyFont.variable} ${devanagariFont.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <AppProviders locale={locale} messages={messages}>{children}</AppProviders>
      </body>
    </html>
  );
}
