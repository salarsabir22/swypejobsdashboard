"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Camera, Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { extractStoragePath, signedStorageUrl } from "@/lib/storage/signed-url"
import { profileMediaPath } from "@/lib/storage/profile-media"
import { getInitials } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

const MAX_MB = 8

export function ProfileHero({
  userId,
  name,
  headline,
  subline,
  avatarUrl,
  coverUrl,
  editable = false,
  photoKind = "avatar",
  actions,
}: {
  userId: string
  name: string
  headline?: string | null
  subline?: ReactNode
  avatarUrl?: string | null
  coverUrl?: string | null
  editable?: boolean
  photoKind?: "avatar" | "logo"
  actions?: ReactNode
}) {
  const router = useRouter()
  const { toast } = useToast()
  const coverInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const [cover, setCover] = useState(coverUrl || "")
  const [photo, setPhoto] = useState(avatarUrl || "")
  const [busy, setBusy] = useState<"cover" | "photo" | null>(null)
  const [viewer, setViewer] = useState<{ src: string; alt: string } | null>(null)
  const recoveredMedia = useRef(new Set<string>())

  useEffect(() => setCover(coverUrl || ""), [coverUrl])
  useEffect(() => setPhoto(avatarUrl || ""), [avatarUrl])

  const upload = async (kind: "cover" | "photo", file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ variant: "destructive", title: "Use an image file" })
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast({ variant: "destructive", title: `Keep it under ${MAX_MB}MB` })
      return
    }

    setBusy(kind)
    const bucket = kind === "photo" && photoKind === "logo" ? "logos" : "avatars"
    const path = profileMediaPath(userId, kind === "cover" ? "cover" : photoKind === "logo" ? "logo" : "avatar")

    try {
      const supabase = createClient()
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
        contentType: file.type,
      })
      if (uploadError) {
        toast({ variant: "destructive", title: "Could not upload", description: uploadError.message })
        return
      }

      const publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
      if (kind === "cover") {
        const { data, error } = await supabase
          .from("profiles")
          .update({ cover_url: publicUrl })
          .eq("id", userId)
          .select("id")
          .maybeSingle()
        if (error || !data) {
          toast({ variant: "destructive", title: "Could not save cover", description: error?.message || "Profile not found." })
          return
        }
      } else if (photoKind === "logo") {
        const [{ data: logoData, error: logoError }, { data: avatarData, error: avatarError }] = await Promise.all([
          supabase.from("recruiter_profiles").update({ logo_url: publicUrl }).eq("id", userId).select("id").maybeSingle(),
          supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId).select("id").maybeSingle(),
        ])
        if (logoError || avatarError || !logoData || !avatarData) {
          toast({
            variant: "destructive",
            title: "Could not save photo",
            description: logoError?.message || avatarError?.message || "Profile not found.",
          })
          return
        }
      } else {
        const { data, error } = await supabase
          .from("profiles")
          .update({ avatar_url: publicUrl })
          .eq("id", userId)
          .select("id")
          .maybeSingle()
        if (error || !data) {
          toast({ variant: "destructive", title: "Could not save photo", description: error?.message || "Profile not found." })
          return
        }
      }

      let displayUrl = publicUrl
      let signingError: unknown = null
      try {
        displayUrl = (await signedStorageUrl(supabase, bucket, publicUrl)) || publicUrl
      } catch (error) {
        signingError = error
      }

      if (kind === "cover") {
        setCover(displayUrl)
        setViewer((current) => current?.alt === "Cover photo" ? { ...current, src: displayUrl } : current)
      } else {
        setPhoto(displayUrl)
        setViewer((current) => current?.alt === "Profile photo" ? { ...current, src: displayUrl } : current)
      }
      if (signingError) {
        toast({
          variant: "destructive",
          title: "Image saved, but its preview could not refresh",
          description: signingError instanceof Error ? signingError.message : "Refresh the page to view it.",
        })
      } else {
        toast({ title: kind === "cover" ? "Cover photo updated" : "Profile photo updated" })
      }
      router.refresh()
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not save image",
        description: error instanceof Error ? error.message : "Please try again.",
      })
    } finally {
      setBusy(null)
    }
  }

  const refreshImageUrl = async (kind: "cover" | "photo") => {
    const currentUrl = kind === "cover" ? cover : photo
    const bucket = kind === "photo" && photoKind === "logo" ? "logos" : "avatars"
    const imagePath = extractStoragePath(bucket, currentUrl)
    const key = `${bucket}:${imagePath || currentUrl}`
    if (!currentUrl) return
    if (recoveredMedia.current.has(key)) {
      toast({
        variant: "destructive",
        title: "Could not load image",
        description: "Refresh the page or upload the image again.",
      })
      return
    }
    recoveredMedia.current.add(key)

    try {
      const freshUrl = await signedStorageUrl(createClient(), bucket, currentUrl)
      if (!freshUrl || freshUrl === currentUrl) {
        toast({
          variant: "destructive",
          title: "Could not load image",
          description: "Refresh the page or upload the image again.",
        })
        return
      }
      if (kind === "cover") {
        setCover(freshUrl)
        setViewer((current) => current?.alt === "Cover photo" ? { ...current, src: freshUrl } : current)
      } else {
        setPhoto(freshUrl)
        setViewer((current) => current?.alt === "Profile photo" ? { ...current, src: freshUrl } : current)
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not refresh image",
        description: error instanceof Error ? error.message : "Refresh the page or upload the image again.",
      })
    }
  }

  const markImageLoaded = (kind: "cover" | "photo") => {
    const currentUrl = kind === "cover" ? cover : photo
    const bucket = kind === "photo" && photoKind === "logo" ? "logos" : "avatars"
    const imagePath = extractStoragePath(bucket, currentUrl)
    recoveredMedia.current.delete(`${bucket}:${imagePath || currentUrl}`)
  }

  const onFile = (kind: "cover" | "photo") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (file) void upload(kind, file)
  }

  const rounded = photoKind === "logo"

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="apple-vibrancy-header relative h-32 sm:h-40">
        {cover ? (
          <button
            type="button"
            className="absolute inset-0 h-full w-full"
            aria-label="View cover photo"
            onClick={() => setViewer({ src: cover, alt: "Cover photo" })}
          >
            <img
              src={cover}
              alt=""
              className="h-full w-full object-cover"
              onError={() => void refreshImageUrl("cover")}
              onLoad={() => markImageLoaded("cover")}
            />
          </button>
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-black/15" />
        {editable ? (
          <>
            <input
              ref={coverInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={onFile("cover")}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="absolute bottom-3 right-3 h-8 rounded-full bg-white/95 text-foreground shadow-sm hover:bg-white"
              disabled={busy !== null}
              loading={busy === "cover"}
              loadingText="Uploading…"
              onClick={() => coverInput.current?.click()}
            >
              <Camera className="h-3.5 w-3.5" />
              {cover ? "Change cover" : "Add cover"}
            </Button>
          </>
        ) : null}
      </div>

      <div className="px-5 pb-6 sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-4">
            <div id="profile-photo" tabIndex={-1} className="relative -mt-12 shrink-0 sm:-mt-14">
              {photo ? (
                <button
                  type="button"
                  className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  aria-label="View profile photo"
                  onClick={() => setViewer({ src: photo, alt: "Profile photo" })}
                >
                  {rounded ? (
                    <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-card ring-4 ring-card sm:h-[6.5rem] sm:w-[6.5rem]">
                      <img
                        src={photo}
                        alt=""
                        className="h-full w-full object-cover"
                        onError={() => void refreshImageUrl("photo")}
                        onLoad={() => markImageLoaded("photo")}
                      />
                    </div>
                  ) : (
                    <Avatar className="h-24 w-24 ring-4 ring-card sm:h-[6.5rem] sm:w-[6.5rem]">
                      <AvatarImage
                        src={photo}
                        alt=""
                        onError={() => void refreshImageUrl("photo")}
                        onLoad={() => markImageLoaded("photo")}
                      />
                      <AvatarFallback className="text-xl font-semibold">{getInitials(name)}</AvatarFallback>
                    </Avatar>
                  )}
                </button>
              ) : rounded ? (
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-card ring-4 ring-card sm:h-[6.5rem] sm:w-[6.5rem]">
                  <span className="font-heading text-xl font-semibold text-muted-foreground">{getInitials(name)}</span>
                </div>
              ) : (
                <Avatar className="h-24 w-24 ring-4 ring-card sm:h-[6.5rem] sm:w-[6.5rem]">
                  <AvatarFallback className="text-xl font-semibold">{getInitials(name)}</AvatarFallback>
                </Avatar>
              )}
              {editable ? (
                <>
                  <input
                    ref={photoInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={onFile("photo")}
                  />
                  <button
                    type="button"
                    className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-card disabled:opacity-60"
                    disabled={busy !== null}
                    aria-label={photo ? "Change profile photo" : "Add profile photo"}
                    onClick={() => photoInput.current?.click()}
                  >
                    {busy === "photo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                  </button>
                </>
              ) : null}
            </div>
            <div className="min-w-0 pt-3 sm:pt-4">
              <h1 className="truncate font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
                {name}
              </h1>
              {headline ? <p className="mt-1 truncate font-body text-sm text-muted-foreground">{headline}</p> : null}
              {subline ? <div className="mt-1">{subline}</div> : null}
            </div>
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2 sm:pt-4">{actions}</div> : null}
        </div>
      </div>
      <Dialog open={Boolean(viewer)} onOpenChange={(open) => { if (!open) setViewer(null) }}>
        <DialogContent className="max-w-[95vw] overflow-hidden border-0 bg-black/90 p-2 sm:max-w-5xl">
          {viewer ? (
            <>
              <DialogTitle className="sr-only">{viewer.alt}</DialogTitle>
              <img src={viewer.src} alt={viewer.alt} className="mx-auto max-h-[85dvh] w-auto max-w-full object-contain" />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
