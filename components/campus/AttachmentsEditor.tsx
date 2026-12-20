"use client"

import { useRef, useState } from "react"
import { FileText, Link2, Paperclip, Upload, X } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"
import {
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  formatBytes,
  labelForUrl,
  normalizeAttachmentUrl,
  type CampusAttachment,
} from "@/lib/campus/attachments"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Add links and uploaded files to an event or announcement. Controlled. */
export function AttachmentsEditor({
  value,
  onChange,
  idPrefix,
  onPendingLinkChange,
}: {
  value: CampusAttachment[]
  onChange: (next: CampusAttachment[]) => void
  idPrefix: string
  /** The link typed but not added yet, so the form can stop it being dropped on publish. */
  onPendingLinkChange?: (url: string) => void
}) {
  const { toast } = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState("")
  const [label, setLabel] = useState("")
  const [uploading, setUploading] = useState(false)
  const full = value.length >= MAX_ATTACHMENTS

  const addLink = () => {
    const normalized = normalizeAttachmentUrl(url)
    if (!normalized) {
      toast({ variant: "destructive", title: "Enter a valid link", description: "For example https://forms.gle/…" })
      return
    }
    if (value.some((row) => row.url === normalized)) {
      setUrl("")
      onPendingLinkChange?.("")
      return
    }
    onChange([...value, { kind: "link", url: normalized, label: label.trim() || labelForUrl(normalized) }])
    setUrl("")
    onPendingLinkChange?.("")
    setLabel("")
  }

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    const room = MAX_ATTACHMENTS - value.length
    const picked = [...files].slice(0, room)
    setUploading(true)
    const added: CampusAttachment[] = []
    for (const file of picked) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast({ variant: "destructive", title: `${file.name} is over 20 MB` })
        continue
      }
      const form = new FormData()
      form.append("file", file)
      const res = await fetch("/api/campus/attachments", { method: "POST", body: form })
      const body = (await res.json().catch(() => null)) as { attachment?: CampusAttachment; error?: string } | null
      if (!res.ok || !body?.attachment) {
        toast({ variant: "destructive", title: `Couldn’t upload ${file.name}`, description: body?.error })
        continue
      }
      added.push(body.attachment)
    }
    setUploading(false)
    if (fileInput.current) fileInput.current.value = ""
    if (added.length) onChange([...value, ...added])
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={`${idPrefix}-attachment-url`} className="flex items-center gap-1.5">
        <Paperclip className="size-3.5" strokeWidth={1.75} />
        Attachments
        <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      <p className="text-[0.8125rem] text-muted-foreground">
        Add a link (registration form, slides, Drive folder) or upload files up to 20 MB — PDF, Word, PowerPoint, images.
      </p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto]">
        <Input
          id={`${idPrefix}-attachment-url`}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value)
            onPendingLinkChange?.(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              addLink()
            }
          }}
          placeholder="https://…"
          disabled={full}
          inputMode="url"
        />
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (optional)"
          aria-label="Link label"
          disabled={full}
        />
        <Button type="button" variant="outline" className="rounded-full" onClick={addLink} disabled={full || !url.trim()}>
          <Link2 className="size-4" />
          Add link
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          multiple
          className="sr-only"
          id={`${idPrefix}-attachment-file`}
          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.gif,.zip"
          onChange={(e) => void upload(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={full || uploading}
          loading={uploading}
          loadingText="Uploading…"
          onClick={() => fileInput.current?.click()}
        >
          <Upload className="size-4" />
          Upload file
        </Button>
        <span className="text-[12px] text-muted-foreground">
          {value.length}/{MAX_ATTACHMENTS}
        </span>
      </div>
      {value.length ? (
        <ul className="space-y-1.5">
          {value.map((row) => (
            <li
              key={row.url}
              className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                {row.kind === "file" ? (
                  <FileText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                ) : (
                  <Link2 className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                )}
                <a href={row.url} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">
                  {row.label}
                </a>
                {row.size ? <span className="shrink-0 text-[12px] text-muted-foreground">{formatBytes(row.size)}</span> : null}
              </span>
              <button
                type="button"
                className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-sj-lav-2 hover:text-foreground"
                aria-label={`Remove ${row.label}`}
                onClick={() => onChange(value.filter((item) => item.url !== row.url))}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
