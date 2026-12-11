import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireCampusStaff } from "@/lib/campus/staff-api"
import { canCampus } from "@/lib/campus/rbac"
import { directoryUniversity } from "@/lib/campus/directory"
import { CAMPUS_ATTACHMENT_BUCKET, MAX_ATTACHMENT_BYTES, type CampusAttachment } from "@/lib/campus/attachments"

export const runtime = "nodejs"

const BLOCKED_EXT = /\.(exe|bat|cmd|com|msi|scr|js|mjs|sh|ps1|vbs|jar|apk|dll|html?|svg)$/i

let bucketReady = false

async function ensureBucket(admin: SupabaseClient) {
  if (bucketReady) return
  const { data } = await admin.storage.getBucket(CAMPUS_ATTACHMENT_BUCKET)
  if (!data) {
    const { error } = await admin.storage.createBucket(CAMPUS_ATTACHMENT_BUCKET, {
      public: true,
      fileSizeLimit: MAX_ATTACHMENT_BYTES,
    })
    if (error && !/already exists/i.test(error.message)) throw new Error(error.message)
  }
  bucketReady = true
}

function safeName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "-")
    .slice(-80)
  return cleaned || "file"
}

/** Upload one file for an event or announcement. Returns a CampusAttachment. */
export async function POST(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  // Event creators (view_events) and announcement authors (view_actions) can attach files.
  if (!canCampus(staff.access, "view_events") && !canCampus(staff.access, "view_actions")) {
    return NextResponse.json({ error: "You don’t have access to upload campus files." }, { status: 403 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get("file")
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 })
  }
  if (file.size <= 0) return NextResponse.json({ error: "That file is empty." }, { status: 400 })
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return NextResponse.json({ error: "Files must be 20 MB or smaller." }, { status: 400 })
  }
  if (BLOCKED_EXT.test(file.name)) {
    return NextResponse.json({ error: "That file type can’t be attached. Use PDF, Office, image, or text files." }, { status: 400 })
  }

  try {
    await ensureBucket(staff.admin)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "File storage isn’t available." },
      { status: 500 }
    )
  }

  const campus = directoryUniversity(staff.university || "platform").replace(/[^\w-]+/g, "-").toLowerCase() || "campus"
  const path = `${campus}/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}-${safeName(file.name)}`
  const { error } = await staff.admin.storage.from(CAMPUS_ATTACHMENT_BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const url = staff.admin.storage.from(CAMPUS_ATTACHMENT_BUCKET).getPublicUrl(path).data.publicUrl
  const attachment: CampusAttachment = {
    kind: "file",
    url,
    label: file.name.slice(0, 120),
    mime: file.type || null,
    size: file.size,
  }
  return NextResponse.json({ attachment })
}
