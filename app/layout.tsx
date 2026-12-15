import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Notifications } from "@/components/Notifications";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Claims Express",
  description: "Report a motor incident, track your claim, and work claims by urgency. Demo app with fictional data.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#115e59",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">
          Skip to content
        </a>
        <SessionProvider>
          <Suspense fallback={<div className="h-15 border-b border-slate-200 bg-white" />}>
            <AppHeader />
          </Suspense>
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6 md:py-8">
            {children}
          </main>
          <Notifications />
          <footer className="border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-500">
            Claims Express · Demo app. All data is fictional.
          </footer>
        </SessionProvider>
      </body>
    </html>
  );
}
