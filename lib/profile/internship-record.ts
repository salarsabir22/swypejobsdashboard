export type InternshipRecordFields = {
  employer_name: string
  role_title: string
  start_date: string | null
  end_date: string | null
  learning_objectives: string | null
}

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

export function internshipRecordFields(raw: unknown): InternshipRecordFields {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  return {
    employer_name: text(body.employer_name, 200),
    role_title: text(body.role_title, 200),
    start_date: text(body.start_date, 10) || null,
    end_date: text(body.end_date, 10) || null,
    learning_objectives: text(body.learning_objectives, 4000) || null,
  }
}

/** Shared by the form and the API. Null means the record can be saved. */
export function internshipRecordError(fields: InternshipRecordFields): string | null {
  if (!fields.employer_name) return "Enter the employer."
  if (!fields.role_title) return "Enter your role."
  for (const value of [fields.start_date, fields.end_date]) {
    if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Pick a valid date."
  }
  if (fields.end_date && !fields.start_date) return "Add a start date too."
  if (fields.start_date && fields.end_date && fields.end_date < fields.start_date) {
    return "The end date must be after the start date."
  }
  return null
}
