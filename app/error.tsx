"use client"

import { PageError } from "@/components/PageError"

export default function RootError({ error }: { error: Error & { digest?: string } }) {
  return <PageError error={error} />
}
