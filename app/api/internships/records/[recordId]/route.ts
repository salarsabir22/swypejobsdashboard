import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { internshipRecordError, internshipRecordFields } from "@/lib/profile/internship-record"

export const runtime = "nodejs"

/** The signed-in student's own record. Once the career office has reviewed it, it can't be changed here. */
async function ownRecord(params: Promise<{ recordId: string }>) {
  const { recordId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) }
  const admin = createAdminClient()
  const { data } = await admin.from("experiential_records").select("id, student_id, status").eq("id", recordId).maybeSingle()
  if (!data || data.student_id !== user.id) {
    return { error: NextResponse.json({ error: "Record not found." }, { status: 404 }) }
  }
  if (data.status !== "self_reported") {
    return {
      error: NextResponse.json(
        { error: "Your career office has already reviewed this record. Ask them to change it." },
        { status: 409 }
      ),
    }
  }
  return { admin, recordId, userId: user.id }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ recordId: string }> }) {
  const own = await ownRecord(params)
  if ("error" in own) return own.error
  const fields = internshipRecordFields(await request.json().catch(() => null))
  const problem = internshipRecordError(fields)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  const { data, error } = await own.admin
    .from("experiential_records")
    .update(fields)
    .eq("id", own.recordId)
    .eq("student_id", own.userId)
    .eq("status", "self_reported")
    .select("id")
  if (error || !data?.length) return NextResponse.json({ error: "Could not save the record. Try again." }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ recordId: string }> }) {
  const own = await ownRecord(params)
  if ("error" in own) return own.error
  const { data, error } = await own.admin
    .from("experiential_records")
    .delete()
    .eq("id", own.recordId)
    .eq("student_id", own.userId)
    .eq("status", "self_reported")
    .select("id")
  if (error || !data?.length) return NextResponse.json({ error: "Could not delete the record. Try again." }, { status: 500 })
  return NextResponse.json({ ok: true })
}
