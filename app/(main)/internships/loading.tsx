import { Skeleton } from "@/components/ui/skeleton"

export default function InternshipsLoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-4 w-[28rem] max-w-full" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-40" />
        {[1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  )
}
