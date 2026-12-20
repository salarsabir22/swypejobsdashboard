/**
 * One row per student: the newest dated record wins, and the rest are counted in `otherRecords`.
 * (QA: "16 placements" were three students hired four or five times each.)
 */
export function onePlacementPerStudent<
  T extends { studentId: string; student: string; date: string | null; otherRecords: number },
>(rows: T[]): T[] {
  const byStudent = new Map<string, T>()
  for (const row of rows) {
    const seen = byStudent.get(row.studentId)
    if (!seen) {
      byStudent.set(row.studentId, { ...row, otherRecords: 0 })
      continue
    }
    const newer = Boolean(row.date) && (!seen.date || row.date! > seen.date)
    byStudent.set(row.studentId, { ...(newer ? row : seen), otherRecords: seen.otherRecords + 1 })
  }
  return [...byStudent.values()].sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1
    if (Boolean(a.date) !== Boolean(b.date)) return a.date ? -1 : 1
    return a.student.localeCompare(b.student)
  })
}
