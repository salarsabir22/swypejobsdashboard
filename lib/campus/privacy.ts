import type { CountRow } from "@/lib/campus/types"

/** Cells smaller than this are never published: with n≈10 a count of 1 can identify a student (QA FEAT-9). */
export const SMALL_CELL = 5

/** Display a count, hiding small non-zero cells as "<5". */
export function fmtSmallCell(n: number | null | undefined) {
  if (n == null) return "—"
  return n > 0 && n < SMALL_CELL ? `<${SMALL_CELL}` : n.toLocaleString("en-GB")
}

/**
 * Fold every group below the threshold into one "Fewer than 5 each" row. If that row
 * would itself be small, it is dropped too, so no published number is below 5.
 */
export function suppressSmallCells(rows: CountRow[]): CountRow[] {
  const safe = rows.filter((row) => row.value >= SMALL_CELL)
  const hidden = rows.filter((row) => row.value > 0 && row.value < SMALL_CELL)
  const hiddenTotal = hidden.reduce((sum, row) => sum + row.value, 0)
  if (hidden.length > 1 && hiddenTotal >= SMALL_CELL) {
    safe.push({ ...hidden[0], label: `Other groups (fewer than ${SMALL_CELL} each)`, value: hiddenTotal })
  }
  return safe
}
