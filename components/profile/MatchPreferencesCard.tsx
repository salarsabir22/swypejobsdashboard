"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

import { GENDER_OPTIONS as GENDERS, normalizeGender } from "@/lib/profile/requirements-options"

/** Fields employers can target: gender (mandatory), department, where you want to work. */
export function MatchPreferencesCard({
  userId,
  gender: initialGender,
  department: initialDepartment,
  locations: initialLocations,
}: {
  userId: string
  gender?: string | null
  department?: string | null
  locations?: string[] | null
}) {
  const { toast } = useToast()
  const [gender, setGender] = useState<string>(normalizeGender(initialGender) || "")
  const [department, setDepartment] = useState(initialDepartment || "")
  const [locations, setLocations] = useState((initialLocations || []).join(", "))
  const [saving, setSaving] = useState(false)

  // The profile column may not exist yet; the API also reads the demographics row.
  useEffect(() => {
    if (gender) return
    let cancelled = false
    void fetch("/api/profile/gender")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { gender?: string | null } | null) => {
        const saved = normalizeGender(body?.gender)
        if (!cancelled && saved) setGender((current) => current || saved)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = async () => {
    setSaving(true)
    if (!gender) {
      setSaving(false)
      toast({ variant: "destructive", title: "Select your gender", description: "It’s required on every student profile." })
      return
    }
    // Gender goes through the API so it's saved even where the profile column doesn't exist yet.
    const genderRes = await fetch("/api/profile/gender", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gender }),
    })
    if (!genderRes.ok) {
      setSaving(false)
      toast({ variant: "destructive", title: "Couldn’t save gender" })
      return
    }
    const supabase = createClient()
    const preferred_locations = locations.split(",").map((s) => s.trim()).filter(Boolean)
    const { error } = await supabase.from("student_profiles").update({ department: department.trim() || null, preferred_locations }).eq("id", userId)
    setSaving(false)
    if (error) {
      const missing = /gender|department|preferred_locations/i.test(error.message)
      toast({ variant: "destructive", title: "Couldn’t save", description: missing ? "These preferences aren’t available on this workspace yet." : error.message })
      return
    }
    toast({ title: "Preferences saved" })
  }

  return (
    <Card className="shadow-sm">
      <CardContent className="space-y-4 p-5">
        <div>
          <h2 className="font-data text-[10px] uppercase tracking-wide text-muted-foreground">Who can match you</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">Gender is required by your career office. Employers only see it when a role is limited by gender.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pref-gender">Gender</Label>
            <Select value={gender} onValueChange={setGender}>
              <SelectTrigger id="pref-gender" aria-required="true">
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                {GENDERS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-dept">Department</Label>
            <Input id="pref-dept" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Finance" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pref-locations">Where you’ll work</Label>
          <Input id="pref-locations" value={locations} onChange={(e) => setLocations(e.target.value)} placeholder="Karachi, Lahore, Remote" />
        </div>
        <Button type="button" size="sm" className="rounded-full" onClick={() => void save()} loading={saving} loadingText="Saving…">
          Save
        </Button>
      </CardContent>
    </Card>
  )
}
