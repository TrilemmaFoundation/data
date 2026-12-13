import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import { SiteHeader } from "@/components/SiteChrome";
import { SiteFooter } from "@/components/SiteFooter";
import { PageviewAnalytics } from "@/components/PageviewAnalytics";
import { FEEDBACK_URL, FOUNDATION_URL, SITE_URL } from "@/lib/seo";
import { siteCopy } from "@/content/site-copy";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: siteCopy.name,
    template: `%s · ${siteCopy.name}`,
  },
  description: siteCopy.metadataDescription,
  referrer: "strict-origin-when-cross-origin",
  applicationName: siteCopy.name,
  authors: [{ name: siteCopy.foundationName, url: FOUNDATION_URL }],
  creator: siteCopy.foundationName,
  publisher: siteCopy.foundationName,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: siteCopy.name,
    title: siteCopy.name,
    description: siteCopy.metadataDescription,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: siteCopy.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteCopy.name,
    description: siteCopy.metadataDescription,
    images: ["/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#F6F5F0",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link
          rel="preload"
          href="/foundation/fonts/poppins-latin-700-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/foundation/fonts/inter-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-full flex-col">
        <a href="#main-content" className="skip-link">
          {siteCopy.skipLinkLabel}
        </a>
        <SiteHeader />
        <main
          id="main-content"
          className="flex-1 pt-[var(--foundation-shell-height,var(--tf-header-height))]"
          tabIndex={-1}
        >
          {children}
          <aside aria-label="About the catalog" className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:px-6">
            <p className="max-w-reading">{siteCopy.footerSummary}</p>
            <a href={FEEDBACK_URL} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{siteCopy.feedbackLabel}</a>
          </aside>
        </main>
        <SiteFooter />
        <PageviewAnalytics />
      </body>
    </html>
  );
}
