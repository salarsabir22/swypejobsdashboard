import { FileText, Link2 } from "lucide-react"
import { formatBytes, type CampusAttachment } from "@/lib/campus/attachments"
import { cn } from "@/lib/utils"

/** Read-only attachment chips for events and announcements (students, alumni, employers, CDC). */
export function AttachmentList({ attachments, className }: { attachments: CampusAttachment[]; className?: string }) {
  if (!attachments.length) return null
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="Attachments">
      {attachments.map((row) => (
        <li key={row.url}>
          <a
            href={row.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-[18rem] items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[0.8125rem] text-foreground hover:bg-sj-lav-2"
          >
            {row.kind === "file" ? (
              <FileText className="size-3.5 shrink-0" strokeWidth={1.75} />
            ) : (
              <Link2 className="size-3.5 shrink-0" strokeWidth={1.75} />
            )}
            <span className="truncate">{row.label}</span>
            {row.size ? <span className="shrink-0 text-muted-foreground">{formatBytes(row.size)}</span> : null}
          </a>
        </li>
      ))}
    </ul>
  )
}
