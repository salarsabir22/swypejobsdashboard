export function insertAtSelection(
  value: string,
  insertion: string,
  selectionStart: number,
  selectionEnd: number
) {
  const start = Math.min(Math.max(selectionStart, 0), value.length)
  const end = Math.min(Math.max(selectionEnd, start), value.length)
  return {
    value: `${value.slice(0, start)}${insertion}${value.slice(end)}`,
    cursor: start + insertion.length,
  }
}
