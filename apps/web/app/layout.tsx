import type { ReactNode } from "react";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "Prep AI — A little more ready, every day",
    template: "%s · Prep AI",
  },
  description:
    "Practice interviews that follow your answers. Explore technical, behavioral, and project questions, save your conversations, and find your next practice step.",
  applicationName: "Prep AI",
  openGraph: {
    title: "Prep AI — A little more ready, every day",
    description: "Thoughtful interview practice, built around your answers.",
    url: "/",
    siteName: "Prep AI",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Prep AI — A little more ready, every day",
    description: "Thoughtful interview practice, built around your answers.",
  },
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Screen readers pick pronunciation from `lang` — resolve it from the same
  // `locale` cookie the LanguageToggle writes (EN default).
  const store = await cookies();
  const lang = store.get("locale")?.value === "vi" ? "vi" : "en";
  return (
    <html lang={lang}>
      <body className="font-sans">
        <noscript>
          <style
            dangerouslySetInnerHTML={{
              __html: ".reveal{opacity:1!important;transform:none!important}",
            }}
          />
        </noscript>
        {children}
      </body>
    </html>
  );
}
