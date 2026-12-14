import { cn } from "@/lib/utils"

/**
 * swypejobs wordmark (Dec 2026 redesign): Inter Bold, tight tracking, blue dot.
 * `size` is the font size in px (sidebar 22, site header 25, footer 29).
 */
export function Logo({
  size = 22,
  tone = "dark",
  className,
}: {
  size?: number
  tone?: "dark" | "light"
  className?: string
}) {
  return (
    <span
      role="img"
      aria-label="swypejobs"
      className={cn(
        "lp-logo-font inline-block whitespace-nowrap font-bold leading-none tracking-[-0.04em]",
        tone === "light" ? "text-white" : "text-sj-ink",
        className
      )}
      style={{ fontSize: size }}
    >
      swypejobs<b className="font-bold text-sj-dot">.</b>
    </span>
  )
}

/** The "s." mark used when the sidebar is collapsed and in the favicon. */
export function LogoMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label="swypejobs"
      className={cn("lp-logo-font inline-block font-bold leading-none tracking-[-0.04em] text-sj-ink", className)}
      style={{ fontSize: size }}
    >
      s<b className="font-bold text-sj-dot">.</b>
    </span>
  )
}
