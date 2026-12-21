"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Camera } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { profileMediaPath } from "@/lib/storage/profile-media"
import { isMissingColumnError } from "@/lib/campus/scheduled-announcements"
import { normalizeExternalUrl } from "@/lib/db-errors"
import { getInitials } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

const MAX_MB = 8

export type AccountProfileDetails = {
  fullName: string
  avatarUrl: string | null
  bio: string | null
  jobTitle: string | null
  phone: string | null
  websiteUrl: string | null
}

/**
 * Photo, name, title, phone, website and bio for career office staff and admins, who have
 * no /profile page of their own (DEV-40). Uses the same avatars bucket as student profiles.
 */
export function AccountProfileCard({ userId, email, initial }: { userId: string; email: string; initial: AccountProfileDetails }) {
  const router = useRouter()
  const { toast } = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState(initial.avatarUrl || "")
  const [uploading, setUploading] = useState(false)
  const [name, setName] = useState(initial.fullName)
  const [jobTitle, setJobTitle] = useState(initial.jobTitle || "")
  const [phone, setPhone] = useState(initial.phone || "")
  const [website, setWebsite] = useState(initial.websiteUrl || "")
  const [bio, setBio] = useState(initial.bio || "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const uploadPhoto = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ variant: "destructive", title: "Use an image file" })
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast({ variant: "destructive", title: `Keep it under ${MAX_MB}MB` })
      return
    }
    setUploading(true)
    try {
      const supabase = createClient()
      const path = profileMediaPath(userId, "avatar")
      const { error: uploadError } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type })
      if (uploadError) {
        toast({ variant: "destructive", title: "Could not upload", description: uploadError.message })
        return
      }
      const publicUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl
      const { data, error: saveError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", userId)
        .select("id")
        .maybeSingle()
      if (saveError || !data) {
        toast({ variant: "destructive", title: "Could not save photo", description: saveError?.message || "Profile not found." })
        return
      }
      setPhoto(publicUrl)
      toast({ title: "Profile photo updated" })
      router.refresh()
    } catch (err) {
      toast({ variant: "destructive", title: "Could not save photo", description: err instanceof Error ? err.message : "Please try again." })
    } finally {
      setUploading(false)
    }
  }

  const removePhoto = async () => {
    setUploading(true)
    const { error: saveError } = await createClient().from("profiles").update({ avatar_url: null }).eq("id", userId)
    setUploading(false)
    if (saveError) {
      toast({ variant: "destructive", title: "Could not remove photo" })
      return
    }
    setPhoto("")
    toast({ title: "Profile photo removed" })
    router.refresh()
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (trimmedName.length < 2) return setError("Enter your full name.")
    const websiteUrl = website.trim() ? normalizeExternalUrl(website) : null
    if (website.trim() && !websiteUrl) return setError("Enter a website like https://www.example.edu.pk.")
    const trimmedPhone = phone.trim()
    if (trimmedPhone && !/^\+?[\d\s()-]{7,20}$/.test(trimmedPhone)) return setError("Enter a phone number like +92 300 1234567.")
    setError(null)
    setSaving(true)
    const supabase = createClient()
    const base = { full_name: trimmedName, bio: bio.trim() || null }
    const extra = { job_title: jobTitle.trim() || null, phone: trimmedPhone || null, website_url: websiteUrl }
    let { error: saveError } = await supabase.from("profiles").update({ ...base, ...extra }).eq("id", userId)
    let extrasSkipped = false
    if (saveError && isMissingColumnError(saveError)) {
      // Title, phone and website need supabase/migrations/20261222_account_profile.sql.
      extrasSkipped = true
      ;({ error: saveError } = await supabase.from("profiles").update(base).eq("id", userId))
    }
    setSaving(false)
    if (saveError) return setError("Couldn’t save your profile. Try again.")
    if (websiteUrl) setWebsite(websiteUrl)
    toast(
      extrasSkipped
        ? { title: "Name and bio saved", description: "Job title, phone and website can’t be saved yet. Ask SwypeJobs support to apply the latest update." }
        : { title: "Profile saved" }
    )
    router.refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-lg">Profile</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="h-20 w-20">
            {photo ? <AvatarImage src={photo} alt="Profile photo" className="object-cover" onError={() => setPhoto("")} /> : null}
            <AvatarFallback className="text-lg">{getInitials(name || email || "?")}</AvatarFallback>
          </Avatar>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ""
                if (file) void uploadPhoto(file)
              }}
            />
            <Button type="button" variant="outline" className="rounded-full" loading={uploading} onClick={() => fileInput.current?.click()}>
              <Camera className="h-4 w-4" />
              {photo ? "Change photo" : "Upload photo"}
            </Button>
            {photo ? (
              <Button type="button" variant="ghost" className="rounded-full" disabled={uploading} onClick={() => void removePhoto()}>
                Remove
              </Button>
            ) : null}
          </div>
          <p className="w-full text-xs text-muted-foreground">JPG or PNG, up to {MAX_MB}MB. Shown in the sidebar, messages and posts.</p>
        </div>

        <form onSubmit={save} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="account-email">Email</Label>
            <Input id="account-email" value={email} disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-name">Full name</Label>
            <Input id="account-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="account-title">Job title</Label>
              <Input
                id="account-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Career Development Director"
                autoComplete="organization-title"
                maxLength={120}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-phone">Phone</Label>
              <Input
                id="account-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                autoComplete="tel"
                maxLength={20}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-website">Website</Label>
            <Input
              id="account-website"
              inputMode="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://www.iobm.edu.pk/career-development"
              autoComplete="url"
              maxLength={300}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-bio">About</Label>
            <Textarea
              id="account-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What you help students and employers with."
              rows={3}
              maxLength={600}
            />
          </div>
          {error ? (
            <p className="text-xs font-medium text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="rounded-full" loading={saving}>
            Save profile
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
