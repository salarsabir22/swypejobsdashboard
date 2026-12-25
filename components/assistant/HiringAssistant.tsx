"use client"

import { useEffect, useRef, useState } from "react"
import { SendHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { MAX_MESSAGE_CHARS, type AssistantMessage } from "@/lib/assistant/hiring"

const NO_JOB = "none"
const GENERAL_IDEAS = ["Draft a job post for a marketing intern", "Which of my jobs has the most applicants?", "Write a polite rejection message"]
const JOB_IDEAS = ["Compare the applicants for this job", "Suggest 5 interview questions", "Improve this job description"]

export function HiringAssistant({ jobs }: { jobs: { id: string; title: string }[] }) {
  const [jobId, setJobId] = useState(NO_JOB)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "nearest" })
  }, [messages, busy])

  const ask = async (question: string) => {
    const content = question.trim()
    if (!content || busy) return
    const next: AssistantMessage[] = [...messages, { role: "user", content }]
    setMessages(next)
    setText("")
    setError(null)
    setBusy(true)
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, jobId: jobId === NO_JOB ? null : jobId }),
      })
      const body = (await res.json().catch(() => null)) as { reply?: string; error?: string } | null
      if (!res.ok || !body?.reply) throw new Error(body?.error || "The assistant couldn’t answer. Try again.")
      setMessages([...next, { role: "assistant", content: body.reply }])
    } catch (err) {
      // Put the question back so it can be sent again.
      setMessages(messages)
      setText(content)
      setError(err instanceof Error ? err.message : "The assistant couldn’t answer. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-sj-line bg-card" aria-label="AI hiring assistant">
      <div className="flex flex-col gap-2 border-b border-sj-line p-4 sm:flex-row sm:items-center">
        <Label htmlFor="assistant-job" className="shrink-0">
          About job
        </Label>
        <Select
          value={jobId}
          onValueChange={(value) => {
            setJobId(value)
            // Answers about one job's applicants don't carry over to another.
            setMessages([])
            setError(null)
          }}
          disabled={busy}
        >
          <SelectTrigger id="assistant-job" className="h-11 sm:h-9 sm:max-w-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_JOB}>No specific job</SelectItem>
            {jobs.map((job) => (
              <SelectItem key={job.id} value={job.id}>
                {job.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="max-h-[55vh] min-h-56 space-y-3 overflow-y-auto p-4" role="log" aria-live="polite">
        {messages.length ? (
          messages.map((message, i) => (
            <div
              key={i}
              className={cn(
                "w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere]",
                message.role === "user" ? "ml-auto bg-sj-violet text-white" : "bg-sj-lav-2 text-sj-ink"
              )}
            >
              <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
              {message.content}
            </div>
          ))
        ) : (
          <div className="flex flex-wrap gap-2">
            {(jobId === NO_JOB ? GENERAL_IDEAS : JOB_IDEAS).map((idea) => (
              <Button key={idea} type="button" variant="outline" className="h-auto min-h-11 whitespace-normal py-2 text-left sm:min-h-9" onClick={() => void ask(idea)}>
                {idea}
              </Button>
            ))}
          </div>
        )}
        {busy ? <p className="text-sm text-sj-muted">Thinking…</p> : null}
        <div ref={end} />
      </div>

      <form
        className="space-y-2 border-t border-sj-line p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void ask(text)
        }}
      >
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex items-end gap-2">
          <Textarea
            aria-label="Your question"
            rows={2}
            maxLength={MAX_MESSAGE_CHARS}
            value={text}
            placeholder="Ask about a job, applicants or a message"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void ask(text)
              }
            }}
          />
          <Button type="submit" size="icon" className="size-11 shrink-0" aria-label="Send" disabled={!text.trim()} loading={busy}>
            <SendHorizontal aria-hidden />
          </Button>
        </div>
        <p className="text-xs text-sj-muted">
          AI can be wrong, so check before you act. The AI provider gets applicants’ skills, studies and work history, not their
          contact details.
        </p>
      </form>
    </section>
  )
}
