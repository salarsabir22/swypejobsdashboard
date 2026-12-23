import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { profileMediaPath } from "@/lib/storage/profile-media"

export const runtime = "nodejs"

const MAX_PHOTO_BYTES = 5 * 1024 * 1024

/**
 * Copy the photo from the student's connected LinkedIn account into the avatars bucket.
 * LinkedIn photo links expire, so the profile keeps its own copy. Only the URL on the
 * linked identity is fetched, never one sent by the browser.
 */
export async function POST() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const identity = user.identities?.find((i) => i.provider === "linkedin_oidc")
  const data = (identity?.identity_data || {}) as Record<string, unknown>
  const raw = typeof data.picture === "string" ? data.picture : typeof data.avatar_url === "string" ? data.avatar_url : ""
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return NextResponse.json({ error: "Your LinkedIn account has no photo to import." }, { status: 404 })
  }
  if (url.protocol !== "https:" || !/(^|\.)licdn\.com$/i.test(url.hostname)) {
    return NextResponse.json({ error: "That LinkedIn photo link isn’t one we can import." }, { status: 400 })
  }

  const response = await fetch(url, { redirect: "error" }).catch(() => null)
  const contentType = response?.headers.get("content-type") || ""
  if (!response?.ok || !contentType.startsWith("image/")) {
    return NextResponse.json({ error: "Couldn’t download your LinkedIn photo." }, { status: 502 })
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length > MAX_PHOTO_BYTES) return NextResponse.json({ error: "Your LinkedIn photo is too large." }, { status: 413 })

  const path = profileMediaPath(user.id, "avatar")
  const { error: uploadError } = await supabase.storage.from("avatars").upload(path, new Blob([bytes as BlobPart], { type: contentType }), {
    contentType,
  })
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })
  const publicUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl
  const { data: saved, error } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id).select("id").maybeSingle()
  if (error || !saved) return NextResponse.json({ error: error?.message || "Profile not found." }, { status: 500 })
  return NextResponse.json({ ok: true, avatarUrl: publicUrl })
}
