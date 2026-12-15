import { cn } from "@/lib/utils"

/** Shared class names for dashboard data tables - use with shadcn `Table`, `TableHead`, `TableCell` */
export const dashTable = {
  /** Outer scroll + frame inside a panel */
  frame: "overflow-hidden rounded-[14px] border border-sj-line bg-white",

  /** TableHead - use with `TableRow` using `headerRow` on the header row */
  head: "text-[13px] font-semibold text-sj-muted",
  headerRow: "border-b border-sj-line bg-[#F8F8F6] hover:bg-[#F8F8F6]",

  cell: "text-sj-ink",
  cellMuted: "text-sj-muted",
  cellNum: "text-right tabular-nums text-sj-ink",

  link: "font-semibold text-sj-ink underline-offset-2 hover:underline",

  empty: "px-4 py-6 text-sm text-sj-muted",
}
