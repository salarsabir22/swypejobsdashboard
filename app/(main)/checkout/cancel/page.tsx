import type { Metadata } from "next"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { PRICING_PATH, UPGRADE_PATH } from "@/lib/plans"

export const metadata: Metadata = { title: "Checkout canceled" }

export default function CheckoutCancelPage() {
  return (
    <Card className="mx-auto mt-6 max-w-xl">
      <CardContent className="space-y-4 p-7 text-center">
        <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-sj-ink">Checkout canceled</h1>
        <p className="text-sm text-sj-muted">Nothing was charged and your company stays on its current plan.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild className="h-10 rounded-full px-5">
            <Link href={UPGRADE_PATH}>Try again</Link>
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-full px-5">
            <Link href={PRICING_PATH}>Compare plans</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
