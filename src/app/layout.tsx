import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import Script from "next/script";
import { THEME_SCRIPT } from "@/components/theme-toggle";
import "./globals.css";

const urbanist = Urbanist({ subsets: ["latin"], variable: "--font-urbanist", display: "swap" });

export const metadata: Metadata = {
  title: { default: "PrepKit — get ready for any interview or exam", template: "%s · PrepKit" },
  description:
    "Drop in your notes, docs or a job description. PrepKit builds flashcards, quizzes and realistic mock interviews and exams from it.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efebfc" },
    { media: "(prefers-color-scheme: dark)", color: "#120d26" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={urbanist.variable}>
      <body className="font-sans">
        {/* Sets dark mode before first paint, so there's no flash of the wrong theme. */}
        <Script id="theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>
        {children}
      </body>
    </html>
  );
}
