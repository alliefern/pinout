import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "./globals.css";
import { THEME_BOOT } from "@/lib/prefs";
import { SITE_URL } from "@/lib/constants";
import { ToastProvider } from "@/components/ui";
import { RebrandNotice } from "@/components/RebrandNotice";
import { MakeoverBanner } from "@/components/MakeoverBanner";


export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Gone Shipping", template: "%s · Gone Shipping" },
  description: "A fast, quiet chat room wiring AI builders together. One room at a time. No DMs. Just clean signal.",
  // ?v= forces browsers to drop the cached Pinout icons. Bump it whenever the icons change.
  icons: {
    icon: [
      { url: "/favicon.svg?v=gs2", type: "image/svg+xml" },
      { url: "/favicon-32.png?v=gs2", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico?v=gs2", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png?v=gs2",
  },
  openGraph: {
    title: "Gone Shipping",
    description: "Plug in. Build on the same board.",
    images: ["/og.png?v=gs2"],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F6F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0B0C" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <MakeoverBanner />
        <ToastProvider>{children}</ToastProvider>
        <RebrandNotice />
      </body>
    </html>
  );
}
