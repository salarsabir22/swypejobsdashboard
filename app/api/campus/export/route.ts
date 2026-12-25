import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { readCampusAccess, writeCampusAudit } from "@/lib/campus/access"
import { canCampus, scopedCampus } from "@/lib/campus/rbac"
import { buildCampusExport, isCampusExportDataset } from "@/lib/campus/export"
import { loadCampusSnapshotFresh } from "@/lib/campus/metrics"
import { strToU8, zipSync } from "fflate"
import { toCsvFiles, toCsvSheets, toPdf } from "@/lib/export/formats"
import { toXlsx, XLSX_MIME } from "@/lib/export/xlsx"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * GET /api/campus/export?dataset=overview|jobs|applications|engagement|departments|outcomes&format=csv|xls|pdf
 */
export async function GET(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const access = await readCampusAccess()
  if (!access) return NextResponse.json({ error: "Campus or admin access required." }, { status: 403 })
  if (!canCampus(access, "export")) {
    return NextResponse.json({ error: "You don’t have access to campus exports." }, { status: 403 })
  }

  const url = new URL(request.url)
  const dataset = url.searchParams.get("dataset")
  if (!isCampusExportDataset(dataset)) {
    return NextResponse.json({ error: "Unknown dataset." }, { status: 400 })
  }
  const formatParam = url.searchParams.get("format") || "csv"
  const format = formatParam === "xls" || formatParam === "xlsx" ? "xls" : formatParam === "pdf" ? "pdf" : "csv"
  const campus = scopedCampus(access, url.searchParams.get("campus"))
  const range = url.searchParams.get("range")
  const from = url.searchParams.get("from")
  const to = url.searchParams.get("to")

  try {
    const snapshot = await loadCampusSnapshotFresh(access, campus, range, { from, to })
    const result = buildCampusExport(snapshot, dataset)
    void writeCampusAudit(access.userId, "export", dataset, dataset, { format, sheets: result.sheets.length, university: campus || null, range: range || null }).catch(() => undefined)

    if (format === "xls") {
      return new NextResponse(Buffer.from(toXlsx(result.sheets)), {
        status: 200,
        headers: {
          "Content-Type": XLSX_MIME,
          "Content-Disposition": `attachment; filename="${result.filename}.xlsx"`,
          "Cache-Control": "no-store",
        },
      })
    }
    if (format === "pdf") {
      const pdf = await toPdf({
        title: result.title,
        subtitle: result.subtitle,
        org: result.org,
        hero: result.hero,
        notes: result.notes,
        sheets: result.sheets,
        layout: "portrait",
      })
      return new NextResponse(Buffer.from(pdf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${result.filename}.pdf"`,
          "Cache-Control": "no-store",
        },
      })
    }

    // A CSV can only hold one table, so a report with several comes as a zip with one file each (DEV-33).
    if (result.sheets.length > 1) {
      const files = Object.fromEntries(toCsvFiles(result.sheets).map((file) => [file.name, strToU8(file.content)]))
      return new NextResponse(Buffer.from(zipSync(files, { level: 6 })), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${result.filename}-csv.zip"`,
          "Cache-Control": "no-store",
        },
      })
    }

    return new NextResponse(toCsvSheets(result.sheets), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}.csv"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Export failed." }, { status: 500 })
  }
}
