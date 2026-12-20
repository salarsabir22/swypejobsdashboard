import { NextResponse } from "next/server"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import { sameCampus } from "@/lib/jobs/curation"

export const runtime = "nodejs"

async function loadCollection(id: unknown) {
  const staff = await requireCampusCapabilityApi("mutate")
  if ("error" in staff) return { error: staff.error }
  const missing = { error: NextResponse.json({ error: "Collection not found." }, { status: 404 }) }
  if (typeof id !== "string" || !id) return missing
  if (!staff.isAdmin && !staff.university) return missing
  const { data } = await staff.admin.from("job_collections").select("id, name, university").eq("id", id).maybeSingle()
  if (!data || (staff.university && !sameCampus(data.university, staff.university))) return missing
  return { staff, collection: data as { id: string; name: string; university: string } }
}

/** Rename a collection. */
export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown; name?: unknown } | null
  const loaded = await loadCollection(body?.id)
  if ("error" in loaded) return loaded.error
  const { staff, collection } = loaded
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 120) : ""
  if (!name) return NextResponse.json({ error: "Enter a name." }, { status: 400 })

  const { data: others } = await staff.admin
    .from("job_collections")
    .select("id, name")
    .eq("university", collection.university)
    .neq("id", collection.id)
  if ((others || []).some((row) => row.name.trim().toLowerCase() === name.toLowerCase())) {
    return NextResponse.json({ error: "Another collection already has that name." }, { status: 409 })
  }
  const { error } = await staff.admin.from("job_collections").update({ name }).eq("id", collection.id)
  if (error) return NextResponse.json({ error: "Could not rename the collection. Try again." }, { status: 500 })
  await writeCampusAudit(staff.user.id, "collection_rename", "job_collection", collection.id, {
    university: collection.university,
    from: collection.name,
    to: name,
  })
  return NextResponse.json({ ok: true })
}

/** Delete a collection and its list. The job posts themselves are not touched. */
export async function DELETE(request: Request) {
  const loaded = await loadCollection(new URL(request.url).searchParams.get("id"))
  if ("error" in loaded) return loaded.error
  const { staff, collection } = loaded
  const failed = () => NextResponse.json({ error: "Could not delete the collection. Try again." }, { status: 500 })
  const items = await staff.admin.from("job_collection_items").delete().eq("collection_id", collection.id)
  if (items.error) return failed()
  const { error } = await staff.admin.from("job_collections").delete().eq("id", collection.id)
  if (error) return failed()
  await writeCampusAudit(staff.user.id, "collection_delete", "job_collection", collection.id, {
    university: collection.university,
    name: collection.name,
  })
  return NextResponse.json({ ok: true })
}
