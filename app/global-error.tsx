"use client"

import "./globals.css"
import { PageError } from "@/components/PageError"

/** Replaces the root layout when the layout itself fails, so it needs its own html and body. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body className="bg-background font-sans text-foreground antialiased">
        <PageError error={error} />
      </body>
    </html>
  )
}
