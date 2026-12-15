"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { COVER_LETTER_QUESTION_ID } from "@/lib/resume/cover-letter"
import { parseScreeningQuestions, type ScreeningQuestion } from "@/lib/jobs/screening"
import { signedStorageUrl } from "@/lib/storage/signed-url"

type AnswerRow = { q: ScreeningQuestion; text: string | null; video: string | null }

export function ApplicationAnswersList({
  jobId,
  studentId,
  screeningQuestions,
}: {
  jobId: string
  studentId: string
  screeningQuestions: unknown
}) {
  const questions = parseScreeningQuestions(screeningQuestions)
  const [rows, setRows] = useState<AnswerRow[]>([])
  const [coverLetter, setCoverLetter] = useState<string | null>(null)
  const questionKey = questions.map((q) => q.id).join(",")

  useEffect(() => {
    const list = parseScreeningQuestions(screeningQuestions)
    const run = async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from("job_application_answers")
        .select("question_id, answer_text, media_url")
        .eq("job_id", jobId)
        .eq("student_id", studentId)
      const byId = new Map((data || []).map((row) => [row.question_id as string, row]))
      const letter = byId.get(COVER_LETTER_QUESTION_ID)?.answer_text as string | null
      setCoverLetter(letter?.trim() || null)
      const next = await Promise.all(
        list.map(async (q) => {
          const row = byId.get(q.id)
          const stored = (row?.media_url as string | null) ?? null
          const video = q.type === "video" ? await signedStorageUrl(supabase, "application-media", stored) : null
          const fallback = !video && stored ? await signedStorageUrl(supabase, "profile-videos", stored) : null
          const publicUrl = !video && !fallback && stored?.startsWith("http") ? stored : null
          return { q, text: (row?.answer_text as string | null) ?? null, video: video || fallback || publicUrl }
        })
      )
      setRows(next)
    }
    void run()
  }, [jobId, studentId, questionKey, screeningQuestions])

  const visible = rows.filter((item) => item.text || item.video)
  if (!coverLetter && visible.length === 0) return null

  return (
    <div className="mt-3 space-y-3 rounded-2xl bg-secondary/50 p-3">
      <p className="text-[0.8125rem] font-semibold">Application answers</p>
      {coverLetter ? (
        <div className="space-y-1">
          <p className="text-[12px] font-medium text-muted-foreground">Cover letter</p>
          <p className="whitespace-pre-wrap text-[0.8125rem] leading-relaxed">{coverLetter}</p>
        </div>
      ) : null}
      {visible.map(({ q, text, video }) => (
        <div key={q.id} className="space-y-1">
          <p className="text-[12px] font-medium text-muted-foreground">{q.prompt}</p>
          {video ? (
            <video src={video} controls className="max-h-48 w-full rounded-xl bg-black" />
          ) : text ? (
            <p className="text-[0.8125rem] leading-relaxed">{text}</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}
