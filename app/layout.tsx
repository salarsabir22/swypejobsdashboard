import type { Metadata, Viewport } from "next"
import { Inter, Inter_Tight } from "next/font/google"
import "./globals.css"
import { THEME_SCRIPT } from "@/lib/theme"
import { Providers } from "@/components/providers"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
})

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-inter-tight",
  display: "swap",
})

export const metadata: Metadata = {
  // Distinct from the marketing site; AppChrome refines it per page (e.g. "Discover · SwypeJobs").
  title: { default: "SwypeJobs Dashboard", template: "%s · SwypeJobs" },
  description:
    "The Tinder-style job platform connecting students and recruiters through mutual swipe-based matching, real-time chat, and community channels.",
  openGraph: {
    title: "swypejobs - Swipe Right on Your Dream Career",
    description:
      "Swipe on jobs. Match with recruiters. Chat directly. No cold emails. No ghosting.",
    type: "website",
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFFFF",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
      </head>
      <body
        className={`${inter.variable} ${interTight.variable} antialiased bg-background text-foreground font-sans selection:bg-primary/15`}
      >
        <Providers>{children}</Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
