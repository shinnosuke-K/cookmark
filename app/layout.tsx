import type { Metadata, Viewport } from "next";
import { TabBar } from "@/components/TabBar";
import { THEME_INIT_SCRIPT } from "@/lib/theme-init";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cookmark",
  description: "夫婦でInstagramのレシピを共有・管理するアプリ",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Cookmark",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  // iOSのシステム背景(systemGroupedBackground)に合わせる
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme は描画前のスクリプトが付けるので、サーバーのHTMLと食い違ってよい
    <html lang="ja" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-bg text-text antialiased">
        <Providers>
          <main className="flex flex-1 flex-col">{children}</main>
          <TabBar />
        </Providers>
      </body>
    </html>
  );
}
