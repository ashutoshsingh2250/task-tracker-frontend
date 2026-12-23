import type { Metadata } from "next";
import { Inter, Manrope, Noto_Sans_Devanagari } from "next/font/google";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { AppProviders } from "../components/app-providers";
import { ServiceWorkerRegistration } from "../components/service-worker-registration";
import { themeInitScript } from "../lib/theme";
import "./globals.css";

export const instant = false;

const displayFont = Manrope({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-manrope",
});

const bodyFont = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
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
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, statusBarStyle: "default", title: "Task Tracker" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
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
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        <AppProviders locale={locale} messages={messages}><ServiceWorkerRegistration />{children}</AppProviders>
      </body>
    </html>
  );
}
