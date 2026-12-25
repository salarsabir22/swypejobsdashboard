"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"

const MAX_CV_BYTES = 10 * 1024 * 1024

/** PDF check, upload and save for a student's CV. Shared by the profile banner and the CV card. */
export function useCvUpload(userId: string, onUploaded?: () => void) {
  const { toast } = useToast()
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const uploadCv = async (file: File | undefined) => {
    if (!file) return
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast({ variant: "destructive", title: "Upload your CV as a PDF" })
      return
    }
    if (file.size > MAX_CV_BYTES) {
      toast({ variant: "destructive", title: "CV must be 10 MB or smaller" })
      return
    }
    setUploading(true)
    const supabase = createClient()
    const path = `${userId}/${crypto.randomUUID()}.pdf`
    const { error: uploadError } = await supabase.storage.from("resumes").upload(path, file, {
      upsert: true,
      contentType: "application/pdf",
    })
    const { error } = uploadError
      ? { error: uploadError }
      : await supabase.from("student_profiles").upsert({ id: userId, resume_url: path }, { onConflict: "id" })
    setUploading(false)
    if (fileInput.current) fileInput.current.value = ""
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t upload your CV", description: error.message })
      return
    }
    toast({ title: "CV uploaded" })
    onUploaded?.()
    router.refresh()
  }

  return { fileInput, uploading, uploadCv }
}
