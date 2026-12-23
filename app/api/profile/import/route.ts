import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { extractStoragePath } from "@/lib/storage/signed-url"
import { extractCvText, MAX_IMPORT_BYTES } from "@/lib/profile/cv-import/extract"
import { parseCvText } from "@/lib/profile/cv-import/parse"

export const runtime = "nodejs"

type Source = "cv" | "linkedin_pdf"

/** The student's saved CV from the resumes bucket. */
async function storedCv(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: row } = await supabase.from("student_profiles").select("resume_url").eq("id", userId).maybeSingle()
  const path = row?.resume_url ? extractStoragePath("resumes", String(row.resume_url)) : null
  if (!path) throw new ImportError("Upload a CV first, then import from it.", 404)

  let { data: blob, error } = await supabase.storage.from("resumes").download(path)
  // Some workspaces only let the owner read through signed URLs; the path is the student's own folder.
  if ((error || !blob) && path.startsWith(`${userId}/`) && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    ;({ data: blob, error } = await createAdminClient().storage.from("resumes").download(path))
  }
  if (error || !blob) throw new ImportError("We couldn’t open your saved CV. Try uploading it again.", 404)
  if (blob.size > MAX_IMPORT_BYTES) throw new ImportError("CV must be 10 MB or smaller.", 413)
  return new Uint8Array(await blob.arrayBuffer())
}

class ImportError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

/**
 * Read a CV (the saved one, or an uploaded CV / LinkedIn "Save to PDF" file) and return
 * parsed suggestions. Nothing is saved here: the student reviews and saves on the page.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  try {
    let source: Source = "cv"
    let bytes: Uint8Array
    const type = request.headers.get("content-type") || ""
    if (type.includes("multipart/form-data")) {
      const form = await request.formData()
      source = form.get("source") === "linkedin_pdf" ? "linkedin_pdf" : "cv"
      const file = form.get("file")
      if (!(file instanceof Blob) || file.size === 0) throw new ImportError("Choose a file to import.")
      if (file.size > MAX_IMPORT_BYTES) throw new ImportError("The file must be 10 MB or smaller.", 413)
      bytes = new Uint8Array(await file.arrayBuffer())
    } else {
      bytes = await storedCv(supabase, user.id)
    }

    const text = await extractCvText(bytes)
    const parsed = parseCvText(text)
    return NextResponse.json({ source, parsed })
  } catch (error) {
    const status = error instanceof ImportError ? error.status : 422
    return NextResponse.json({ error: error instanceof Error ? error.message : "Couldn’t read that file." }, { status })
  }
}
