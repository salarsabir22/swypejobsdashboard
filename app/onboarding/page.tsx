"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Logo } from "@/components/brand/Logo"
import { createClient } from "@/lib/supabase/client"
import {
  Loader2, X, Plus, GraduationCap, Building2, CheckCircle2,
  AlertCircle, Info, ExternalLink, FileText, ImageIcon,
  Check, Handshake, Briefcase, MessageCircle, Star, TrendingUp, Users,
  ChevronRight, Send, Bell, Video, Lock, Globe
} from "lucide-react"
import { CompanyPicker } from "@/components/profile/CompanyPicker"
import { ExperienceList } from "@/components/profile/ExperienceList"
import { parseCareerHistory, serializeCareerHistory, validateWorkHistory, type CareerHistory } from "@/lib/profile/career"
import { onboardingProfileUpdate } from "@/lib/profile/onboarding"
import { profileMediaPath } from "@/lib/storage/profile-media"
import { JOB_CATEGORIES, MAX_TOOLS, SKILL_SUGGESTIONS, TOOL_SUGGESTIONS } from "@/lib/profile/options"
import { TagInput } from "@/components/profile/TagInput"
import {
  contactFromMetadata,
  contactIssues,
  isValidPersonalEmail,
  isValidPhone,
  mergeContact,
  saveStudentContact,
} from "@/lib/profile/contact"
import { isCompanySchemaMissing } from "@/lib/companies"
import { UniversityPicker } from "@/components/profile/UniversityPicker"
import { COMPANY_INDUSTRIES, EMPLOYEE_RANGES } from "@/lib/company-options"
import { normalizeCalendlyUrl } from "@/lib/hiring/interview-invite"
import { IOBM_UNIVERSITY_NAME } from "@/lib/sso/iobm"
import { employerHomeAfterOnboarding } from "@/lib/auth/signup"
import {
  IOBM_COLLEGES,
  IOBM_STUDENT_ID_HELP,
  IOBM_STUDENT_ID_PLACEHOLDER,
  iobmCollegeById,
  iobmCollegeByName,
  iobmCollegeIdForProgram,
  iobmProgramsForCollege,
  isValidIobmStudentId,
  normalizeIobmStudentId,
  type IobmCollegeId,
} from "@/lib/sso/iobm-programs"
import { cn, getInitials } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import type { UserRole } from "@/types"
import { GENDER_OPTIONS, normalizeGender } from "@/lib/profile/requirements-options"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/* ─────────────────────────────────────────────
   Constants
───────────────────────────────────────────── */
const STEPS_STUDENT = [
  {
    title: "How should employers reach you?",
    description: "Employers see your phone and email only after you match with them.",
    required: true,
  },
  { title: "Where did you learn?", description: "Your school, what you studied, and when you finish.", required: true },
  { title: "What have you done so far?", description: "Jobs, internships, projects or fellowships. Small ones count.", required: false },
  { title: "Skills and interests", description: "Pick at least three skills. We use them to rank jobs for you.", required: true },
  { title: "Links and CV", description: "Your LinkedIn and CV are required. The rest is optional.", required: true },
]
const STEPS_RECRUITER = [
  { title: "Company", description: "Company name, description, and website.", required: true },
  { title: "Hiring & video", description: "Your bio, hiring focus, optional video, and review status.", required: false },
]
const STUDENT_DRAFT_PREFIX = "swypejobs-onboarding-student:"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function RequiredMark() {
  return <span className="text-destructive" aria-hidden="true">*</span>
}

/* ─────────────────────────────────────────────
   Animated product demo
───────────────────────────────────────────── */

/* ─────────────────────────────────────────────
   Browser-style preview (clean tab + omnibar)
───────────────────────────────────────────── */
function BrowserFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1728px] overflow-hidden rounded-xl border border-border/90 bg-card shadow-[0_22px_44px_-14px_rgba(15,23,42,0.2)] ring-1 ring-black/[0.04]">
      {/* Title bar */}
      <div className="flex h-8 items-center border-b border-border bg-muted/55 px-3">
        <div className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-[#FF5F57] ring-1 ring-black/[0.08]" />
          <span className="size-2.5 rounded-full bg-[#FEBC2E] ring-1 ring-black/[0.08]" />
          <span className="size-2.5 rounded-full bg-[#28C840] ring-1 ring-black/[0.08]" />
        </div>
      </div>
      {/* Tab strip - single active tab */}
      <div className="border-b border-border bg-muted/75 px-1.5 pt-1.5">
        <div className="flex max-w-full items-center gap-2 rounded-t-lg border border-b-0 border-border bg-background px-3 py-2 shadow-[0_-1px_0_0_var(--background)]">
          <Globe className="size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="truncate font-data text-[11px] font-medium tracking-tight text-foreground">swypejobs.app</span>
        </div>
      </div>
      {/* Omnibox */}
      <div className="border-b border-border bg-muted/30 px-2 py-2">
        <div className="flex h-8 items-center gap-2 rounded-lg border border-border bg-background px-2.5">
          <Lock className="size-3 shrink-0 text-emerald-600" aria-hidden />
          <span className="min-w-0 flex-1 truncate font-data text-[10px] text-muted-foreground tabular-nums">
            https://swypejobs.app/discover
          </span>
        </div>
      </div>
      {/* Viewport - comfortable desktop preview (Discover-style) */}
      <div className="h-[min(540px,52vh)] min-h-[440px] w-full overflow-x-auto overflow-y-hidden bg-background xl:h-[min(580px,54vh)] xl:min-h-[480px]">
        {children}
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────
   STUDENT demo screens
───────────────────────────────────────────── */
const STUDENT_JOBS = [
  {
    title: "Frontend Engineer", company: "Systems Limited", salary: "PKR 180-250k",
    type: "Full-time · Hybrid, Lahore", match: 95,
    accent: "#1E3A8A", accentBg: "rgba(30,58,138,0.15)",
    skills: ["React", "TypeScript", "GraphQL"],
    perks: ["Hybrid", "Health cover", "Learning budget"],
  },
  {
    title: "Product Manager", company: "Jazz (VEON Pakistan)", salary: "PKR 150-200k",
    type: "Internship · Islamabad", match: 91,
    accent: "#000000", accentBg: "rgba(255,255,255,0.06)",
    skills: ["Product", "Figma", "Analytics"],
    perks: ["Mentorship", "Return offer potential", "Office perks"],
  },
  {
    title: "Data Analyst", company: "Daraz Pakistan", salary: "PKR 120-180k",
    type: "Full-time · Karachi", match: 88,
    accent: "#F57224", accentBg: "rgba(245,114,36,0.12)",
    skills: ["Python", "SQL", "Tableau"],
    perks: ["Flexible hours", "Learning budget", "Team offsites"],
  },
]

function StudentSwipeScreen({ cardIdx }: { cardIdx: number }) {
  const card = STUDENT_JOBS[cardIdx % STUDENT_JOBS.length]
  const back = STUDENT_JOBS[(cardIdx + 1) % STUDENT_JOBS.length]
  return (
    <div className="h-full flex flex-col bg-background">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-border px-4 pb-3 pt-4">
        <div>
          <p className="font-heading text-sm font-bold text-foreground">Discover</p>
          <p className="font-body text-[10px] text-muted-foreground">Open roles</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-muted">
              <Bell className="h-3.5 w-3.5 text-foreground" />
            </div>
            <div className="absolute -right-0.5 -top-0.5 flex h-3 w-3 items-center justify-center rounded-full border border-background bg-red-500">
              <span className="font-data text-[7px] font-bold text-primary-foreground">3</span>
            </div>
          </div>
        </div>
      </div>

      {/* Card stack */}
      <div className="flex-1 relative mx-4 mb-3">
        {/* Back card (peeking) */}
        <div
          className="absolute inset-x-3 top-2 bottom-0 z-[1] overflow-hidden rounded-2xl border border-border"
          style={{ background: back.accentBg, transform: "scale(0.95) translateY(6px)" }}
        >
          <div className="p-4 pt-5">
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-2xl border border-border"
              style={{ background: back.accentBg }}>
              <Briefcase className="h-4 w-4 text-[#64748B]" />
            </div>
            <p className="font-heading font-semibold text-sm text-black/60">{back.title}</p>
            <p className="font-body text-[10px] text-[#334155]">{back.company}</p>
          </div>
        </div>

        {/* Front card */}
        <div className="absolute inset-0 z-[2] flex flex-col overflow-hidden rounded-2xl border border-border"
          style={{ background: card.accentBg, boxShadow: `0 20px 40px -12px rgba(15, 23, 42, 0.12), 0 0 0 1px rgba(15, 23, 42, 0.06), 0 0 32px -12px ${card.accent}35` }}>

          {/* Card top accent bar */}
          <div className="h-1 w-full" style={{ background: card.accent }} />

          <div className="flex-1 p-4 flex flex-col">
            {/* Company row */}
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border"
                  style={{ background: card.accentBg, boxShadow: `0 0 20px -5px ${card.accent}50` }}>
                  <Briefcase className="h-5 w-5" style={{ color: card.accent === "#000000" ? "#94A3B8" : card.accent }} />
                </div>
                <div>
                  <p className="font-heading font-bold text-sm text-black leading-tight">{card.company}</p>
                  <p className="font-body text-[10px] text-[#64748B]">{card.type}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 bg-white0/12 border border-neutral-500/25 rounded-full px-2 py-0.5">
                <div className="w-1 h-1 rounded-full bg-neutral-400" />
                <span className="font-data text-[9px] text-neutral-400 font-bold">{card.match}%</span>
              </div>
            </div>

            {/* Role + salary */}
            <p className="font-heading font-bold text-xl text-black mb-0.5 leading-tight">{card.title}</p>
            <p className="font-body text-sm font-semibold mb-3" style={{ color: card.accent === "#000000" ? "#94A3B8" : card.accent }}>{card.salary}</p>

            {/* Skills */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {card.skills.map(s => (
                <span key={s} className="font-data text-[10px] px-2 py-0.5 rounded-full border"
                  style={{ background: `${card.accentBg}`, borderColor: `${card.accent}30`, color: card.accent === "#000000" ? "#94A3B8" : card.accent }}>
                  {s}
                </span>
              ))}
            </div>

            {/* Divider */}
            <div className="mb-3 h-px bg-border" />

            {/* Perks */}
            <div className="space-y-1.5 flex-1">
              {card.perks.map(p => (
                <div key={p} className="flex items-center gap-2">
                  <CheckCircle2 className="h-3 w-3 text-neutral-400 shrink-0" />
                  <span className="font-body text-[11px] text-[#64748B]">{p}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Swipe buttons */}
          <div className="mt-3 flex items-center justify-center gap-5 border-t border-border px-4 py-3">
            <Button type="button" size="icon" variant="outline" className="h-11 w-11 border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20">
              <X className="h-[18px] w-[18px]" />
            </Button>
            <Button
              type="button"
              size="icon"
              className="h-14 w-14 ring-2 ring-primary/20"
            >
              <Check className="h-6 w-6" strokeWidth={2.5} />
            </Button>
            <Button type="button" size="icon" variant="secondary" className="h-11 w-11">
              <Star className="h-[18px] w-[18px] text-muted-foreground" />
            </Button>
          </div>
        </div>
      </div>

      {/* Bottom hint */}
      <div className="flex items-center justify-center gap-4 pb-8 pt-1">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <X className="h-3 w-3 opacity-70" />
          <span className="font-body text-[10px]">Pass</span>
        </div>
        <div className="h-1 w-1 rounded-full bg-muted-foreground/25" />
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Check className="h-3 w-3 opacity-70" />
          <span className="font-body text-[10px]">Apply</span>
        </div>
        <div className="h-1 w-1 rounded-full bg-muted-foreground/25" />
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Star className="h-3 w-3 opacity-70" />
          <span className="font-body text-[10px]">Save</span>
        </div>
      </div>
    </div>
  )
}

function StudentMatchScreen() {
  return (
    <div className="h-full flex flex-col bg-background relative overflow-hidden">
      {/* Burst rings */}
      {[80, 130, 190].map((size, i) => (
        <div key={i} className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#FAFAFA] opacity-[0.08] animate-ping"
          style={{ width: size, height: size, animationDelay: `${i * 0.4}s`, animationDuration: "2.5s" }} />
      ))}
      <div className="absolute top-0 left-0 right-0 h-48 bg-white/80" />

      <div className="flex-1 flex flex-col items-center justify-center px-5 relative z-10">
        {/* Avatars */}
        <div className="flex items-center gap-0 mb-5">
          <div className="w-16 h-16 rounded-full bg-neutral-200 border-[3px] border-border flex items-center justify-center shadow-[0_0_20px_-4px_rgba(255,255,255,0.6)] z-10">
            <GraduationCap className="h-8 w-8 text-black" />
          </div>
          <div className="w-9 h-9 rounded-full bg-neutral-200 border-2 border-border flex items-center justify-center -mx-1 z-20 shadow-[0_0_16px_-4px_rgba(255,255,255,0.8)]">
            <Handshake className="h-4 w-4 text-black" />
          </div>
          <div className="w-16 h-16 rounded-full bg-neutral-700 border-[3px] border-border flex items-center justify-center z-10">
            <Building2 className="h-8 w-8 text-black" />
          </div>
        </div>

        <div className="text-xs text-neutral-900 mb-1.5 bg-white/10 border border-[#FAFAFA]/20 rounded-full px-3 py-0.5">
          New Match
        </div>
        <h3 className="font-heading font-bold text-2xl text-black mb-1">Match</h3>
        <p className="font-body text-xs text-[#4A5568] mb-1 text-center">
          You and Systems Limited both expressed interest
        </p>

        {/* Job preview */}
        <div className="mb-5 mt-3 flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15">
            <Briefcase className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-body text-xs font-semibold text-foreground">Frontend Engineer</p>
            <p className="font-body text-[10px] text-muted-foreground">Systems Limited · PKR 180-250k</p>
          </div>
          <span className="font-data rounded-full border border-border bg-muted px-2 py-0.5 text-[9px] text-muted-foreground">
            95%
          </span>
        </div>

        <Button type="button" className="mb-2.5 h-10 w-full rounded-xl">
          Send message
        </Button>
        <Button type="button" variant="outline" className="h-10 w-full rounded-xl">
          Continue browsing
        </Button>
      </div>
    </div>
  )
}

function StudentChatScreen() {
  const msgs = [
    { from: "them", text: "Hi - we liked your profile. Are you free to chat?" },
    { from: "me", text: "Yes, I am interested in the role." },
    { from: "them", text: "Can you do a call Thursday at 3pm?" },
    { from: "me", text: "Thursday works." },
    { from: "them", text: "Sending a calendar invite." },
  ]
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="flex items-center gap-3 border-b border-border px-4 pb-3 pt-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-border bg-primary text-primary-foreground">
          <Building2 className="h-[18px] w-[18px]" />
        </div>
        <div className="flex-1">
          <p className="font-body text-xs font-bold text-foreground">Sarah · Systems Limited Recruiter</p>
          <div className="flex items-center gap-1">
            <div className="h-1.5 w-1.5 rounded-full bg-primary/80" />
            <span className="font-data text-[9px] text-muted-foreground">Online now</span>
          </div>
        </div>
        <div className="flex h-7 w-7 items-center justify-center rounded-xl border border-border bg-muted">
          <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
        </div>
      </div>
      <div className="flex-1 px-3 py-3 space-y-2 overflow-hidden flex flex-col justify-end">
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex items-end gap-2", m.from === "me" ? "justify-end" : "justify-start")}>
            {m.from === "them" && (
              <div className="w-5 h-5 rounded-full bg-neutral-700 flex items-center justify-center shrink-0 mb-0.5">
                <Building2 className="h-3 w-3 text-black" />
              </div>
            )}
            <div
              className={cn(
                "max-w-[78%] px-3 py-2 font-body text-[11px] leading-relaxed",
                m.from === "me"
                  ? "rounded-2xl rounded-br-sm bg-primary text-primary-foreground shadow-sm"
                  : "rounded-2xl rounded-bl-sm border border-border bg-muted text-foreground"
              )}
            >
              {m.text}
            </div>
          </div>
        ))}
      </div>
      <div className="px-3 pb-6 pt-2">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2.5">
          <span className="flex-1 font-body text-[11px] text-muted-foreground">Write a message…</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Send className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </div>
  )
}

function StudentProfileScreen() {
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="h-28 relative bg-white">
        <div className="absolute inset-x-0 top-8 flex items-center justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-border bg-primary text-primary-foreground">
            <GraduationCap className="h-8 w-8" />
          </div>
        </div>
      </div>
      <div className="flex-1 px-4 pt-2 pb-4 flex flex-col overflow-hidden">
        <div className="text-center mb-3">
          <p className="font-heading font-bold text-sm text-black">Alex Johnson</p>
          <p className="font-body text-[10px] text-[#4A5568]">B.Sc. Computer Science · NUST · 2026</p>
          <div className="flex items-center justify-center gap-1.5 mt-2">
            {["React", "Python", "Node.js", "+4"].map(s => (
              <span key={s} className="font-data text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 border border-[#FAFAFA]/20 text-neutral-900">{s}</span>
            ))}
          </div>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2">
          {[{ l: "Matches", v: "12", c: "text-foreground" }, { l: "Views", v: "84", c: "text-muted-foreground" }, { l: "Score", v: "94%", c: "text-muted-foreground" }].map(({ l, v, c }) => (
            <div key={l} className="rounded-2xl border border-border bg-card p-2 text-center">
              <p className={cn("font-heading text-base font-bold", c)}>{v}</p>
              <p className="font-data text-[9px] text-muted-foreground">{l}</p>
            </div>
          ))}
        </div>
        <p className="mb-2 text-xsr text-muted-foreground">Activity</p>
        <div className="space-y-1.5">
          {[
            { icon: Star, text: "Systems Limited shortlisted you", t: "2m ago", c: "text-foreground", bg: "bg-primary/10" },
            { icon: MessageCircle, text: "New message from Jazz", t: "1h ago", c: "text-muted-foreground", bg: "bg-muted" },
            { icon: TrendingUp, text: "Profile views +23% this week", t: "Today", c: "text-muted-foreground", bg: "bg-muted" },
          ].map(({ icon: Icon, text, t, c, bg }) => (
            <div key={text} className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-2">
              <div className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", bg)}>
                <Icon className={cn("h-3 w-3", c)} />
              </div>
              <span className="flex-1 font-body text-[10px] leading-tight text-muted-foreground">{text}</span>
              <span className="shrink-0 font-data text-[9px] text-muted-foreground">{t}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────
   RECRUITER demo screens
───────────────────────────────────────────── */
const RECRUITER_CANDIDATES = [
  {
    name: "Ayesha Khan", university: "LUMS", degree: "B.Sc. CS", grad: "2026",
    match: 97, skills: ["React", "TypeScript", "Node.js"],
    gpa: "3.9", projects: 12, accent: "#D4D4D4",
    highlight: "Shipped a campus app used by 10k students",
  },
  {
    name: "Hamza Ali", university: "NUST", degree: "M.Sc. Data Science", grad: "2025",
    match: 93, skills: ["Python", "ML", "SQL"],
    gpa: "4.0", projects: 8, accent: "#A3A3A3",
    highlight: "Published ML research and interned at a local fintech",
  },
  {
    name: "Fatima Zahra", university: "FAST-NUCES", degree: "B.Sc. CS", grad: "2026",
    match: 89, skills: ["Java", "Go", "Kubernetes"],
    gpa: "3.8", projects: 15, accent: "#8B5CF6",
    highlight: "OSS contributor with 2.4k GitHub stars",
  },
]

function RecruiterSwipeScreen({ cardIdx }: { cardIdx: number }) {
  const card = RECRUITER_CANDIDATES[cardIdx % RECRUITER_CANDIDATES.length]
  const back = RECRUITER_CANDIDATES[(cardIdx + 1) % RECRUITER_CANDIDATES.length]
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="flex items-center justify-between border-b border-border px-4 pb-3 pt-4">
        <div>
          <p className="font-heading text-sm font-bold text-foreground">Find Talent</p>
          <p className="font-body text-[10px] text-muted-foreground">Candidates matching your roles</p>
        </div>
        <div className="flex items-center gap-1 bg-white0/10 border border-neutral-500/20 rounded-full px-2.5 py-1">
          <div className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-pulse" />
          <span className="font-data text-[9px] text-neutral-400">34 new</span>
        </div>
      </div>

      <div className="flex-1 relative mx-4 mb-3">
        {/* Back card */}
        <div className="absolute inset-x-3 top-2 bottom-0 rounded-2xl border border-border bg-muted overflow-hidden"
          style={{ transform: "scale(0.95) translateY(6px)", zIndex: 1 }}>
          <div className="h-16 bg-muted" />
          <div className="px-3 -mt-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-border bg-muted-foreground/15">
              <span className="font-heading font-bold text-base text-black/40">{back.name[0]}</span>
            </div>
            <p className="font-heading font-semibold text-sm text-black/40 mt-2">{back.name}</p>
            <p className="font-body text-[10px] text-[#1E293B]">{back.university}</p>
          </div>
        </div>

        {/* Front card */}
        <div
          className="absolute inset-0 z-[2] flex flex-col overflow-hidden rounded-2xl border border-border bg-card"
          style={{ boxShadow: `0 20px 40px -12px rgba(15, 23, 42, 0.12), 0 0 0 1px rgba(15, 23, 42, 0.06), 0 0 32px -12px ${card.accent}35` }}
        >

          {/* Cover */}
          <div className="relative h-[90px] shrink-0 bg-muted">
            <div className="absolute inset-x-0 bottom-0 h-px bg-border" />
            {/* School badge */}
            <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-xl border border-border bg-background/90 px-2 py-1 backdrop-blur-sm">
              <GraduationCap className="h-3 w-3 text-muted-foreground" />
              <span className="font-data text-[9px] text-muted-foreground">{card.university}</span>
            </div>
          </div>

          {/* Avatar overlapping cover */}
          <div className="mb-2 -mt-7 flex items-end gap-3 px-4">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[3px] border-card"
              style={{ background: `${card.accent}35` }}
            >
              <span className="font-heading font-bold text-xl text-black">{card.name[0]}</span>
            </div>
            <div className="mb-1 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-heading font-bold text-sm text-black">{card.name}</p>
                <div className="flex items-center gap-1 rounded-full px-1.5 py-0.5"
                  style={{ background: `${card.accent}15`, border: `1px solid ${card.accent}30` }}>
                  <div className="w-1 h-1 rounded-full" style={{ background: card.accent }} />
                  <span className="font-data text-[9px] font-bold" style={{ color: card.accent }}>{card.match}%</span>
                </div>
              </div>
              <p className="font-body text-[10px] text-[#4A5568]">{card.degree} · {card.grad}</p>
            </div>
          </div>

          <div className="px-4 flex-1 flex flex-col">
            {/* Highlight */}
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2">
              <Star className="mt-0.5 h-3 w-3 shrink-0" style={{ color: card.accent }} />
              <p className="font-body text-[10px] leading-relaxed text-muted-foreground">{card.highlight}</p>
            </div>

            {/* Skills */}
            <div className="mb-3 flex flex-wrap gap-1.5">
              {card.skills.map(s => (
                <span key={s} className="font-data text-[10px] px-2 py-0.5 rounded-full"
                  style={{ background: `${card.accent}12`, border: `1px solid ${card.accent}25`, color: card.accent }}>
                  {s}
                </span>
              ))}
            </div>

            {/* Stats row */}
            <div className="mb-auto grid grid-cols-3 gap-2">
              {[{ l: "GPA", v: card.gpa }, { l: "Projects", v: card.projects.toString() }, { l: "Match", v: `${card.match}%` }].map(({ l, v }) => (
                <div key={l} className="rounded-xl border border-border bg-muted/40 p-2 text-center">
                  <p className="font-heading font-bold text-sm text-black">{v}</p>
                  <p className="font-data text-[9px] text-[#334155]">{l}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Swipe buttons */}
          <div className="mt-3 flex items-center justify-center gap-5 border-t border-border px-4 py-3">
            <Button type="button" size="icon" variant="outline" className="h-11 w-11 border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20">
              <X className="h-[18px] w-[18px]" />
            </Button>
            <Button
              type="button"
              size="icon"
              className="h-14 w-14 ring-2 ring-primary/20"
            >
              <Check className="h-6 w-6" strokeWidth={2.5} />
            </Button>
            <Button type="button" size="icon" variant="secondary" className="h-11 w-11">
              <Star className="h-[18px] w-[18px] text-muted-foreground" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 pb-8 pt-1">
        <span className="font-body text-[10px] text-muted-foreground">Pass</span>
        <div className="h-1 w-1 rounded-full bg-muted-foreground/25" />
        <span className="font-body text-[10px] text-muted-foreground/80">Interested</span>
        <div className="h-1 w-1 rounded-full bg-muted-foreground/25" />
        <span className="font-body text-[10px] text-muted-foreground">Save</span>
      </div>
    </div>
  )
}

function RecruiterMatchScreen() {
  return (
    <div className="h-full flex flex-col bg-background relative overflow-hidden">
      {[80, 130, 190].map((size, i) => (
        <div key={i} className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-neutral-500 opacity-[0.06] animate-ping"
          style={{ width: size, height: size, animationDelay: `${i * 0.5}s`, animationDuration: "2.5s" }} />
      ))}
      <div className="absolute inset-0 bg-white/40" />

      <div className="flex-1 flex flex-col items-center justify-center px-5 relative z-10">
        <div className="mb-4 flex items-center gap-0">
          <div className="z-10 flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-border bg-primary/15">
            <span className="font-heading text-xl font-bold text-primary">A</span>
          </div>
          <div className="z-20 -mx-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-border bg-primary text-primary-foreground">
            <Handshake className="h-4 w-4" />
          </div>
          <div className="z-10 flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-border bg-muted">
            <Building2 className="h-8 w-8 text-foreground" />
          </div>
        </div>

        <div className="text-xs text-neutral-400 mb-1.5 bg-white0/10 border border-neutral-500/20 rounded-full px-3 py-0.5">
          Candidate Match
        </div>
        <h3 className="font-heading font-bold text-2xl text-black mb-1">Match</h3>
        <p className="font-body text-xs text-[#4A5568] text-center mb-4">
          Alex Chen also expressed interest in your posting
        </p>

        {/* Candidate preview */}
        <div className="mb-5 flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
            <span className="font-heading text-sm font-bold text-muted-foreground">A</span>
          </div>
          <div className="flex-1">
            <p className="font-body text-xs font-semibold text-foreground">Alex Chen · NUST</p>
            <p className="font-body text-[10px] text-muted-foreground">React · TypeScript · Node.js</p>
          </div>
          <span className="font-data rounded-full border border-border bg-muted px-2 py-0.5 text-[9px] text-muted-foreground">
            97%
          </span>
        </div>

        <Button type="button" className="mb-2.5 h-10 w-full rounded-xl">
          Start conversation
        </Button>
        <Button type="button" variant="outline" className="h-10 w-full rounded-xl">
          View profile
        </Button>
      </div>
    </div>
  )
}

function RecruiterPipelineScreen() {
  const candidates = [
    { name: "Alex Chen", role: "Frontend Eng", match: 97, status: "Matched", dot: "bg-neutral-400", uni: "NUST" },
    { name: "Sara Kim",  role: "Data Analyst",  match: 93, status: "Interview", dot: "bg-primary", uni: "LUMS" },
    { name: "Jake Moore", role: "Backend Eng", match: 89, status: "Reviewing", dot: "bg-blue-400", uni: "FAST-NUCES" },
    { name: "Priya Patel", role: "PM Intern",  match: 84, status: "New",       dot: "bg-neutral-400", uni: "IBA Karachi" },
  ]
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="border-b border-border px-4 pb-3 pt-4">
        <p className="font-heading text-sm font-bold text-foreground">Your Pipeline</p>
        <p className="font-body text-[10px] text-muted-foreground">Frontend Engineer · 34 matches</p>
      </div>

      {/* Stats row */}
      <div className="mb-3 grid grid-cols-3 gap-2 px-4">
        {[{ l: "Total", v: "34", c: "text-foreground" }, { l: "Interviews", v: "6", c: "text-foreground" }, { l: "Hired", v: "2", c: "text-muted-foreground" }].map(({ l, v, c }) => (
          <div key={l} className="rounded-2xl border border-border bg-card py-2.5 text-center">
            <p className={cn("font-heading text-lg font-bold", c)}>{v}</p>
            <p className="font-data text-[9px] text-muted-foreground">{l}</p>
          </div>
        ))}
      </div>

      <div className="flex-1 space-y-2 overflow-hidden px-4">
        <p className="text-xsr text-muted-foreground">Candidates</p>
        {candidates.map((c) => (
          <div key={c.name} className="flex items-center gap-2.5 rounded-2xl border border-border bg-card p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted font-heading text-sm font-bold text-muted-foreground">
              {c.name[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-body text-xs font-semibold text-foreground">{c.name}</p>
              <p className="truncate font-body text-[10px] text-muted-foreground">
                {c.uni} · {c.role}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-data text-[10px] font-bold text-foreground">{c.match}%</p>
              <div className="flex items-center justify-end gap-1">
                <div className={cn("h-1.5 w-1.5 rounded-full", c.dot)} />
                <span className="font-data text-[9px] text-muted-foreground">{c.status}</span>
              </div>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </div>
        ))}
      </div>
      <div className="px-4 pb-8 pt-2">
        <Button
          type="button"
          variant="secondary"
          className="h-9 w-full rounded-2xl text-xs"
        >
          + Post Another Job
        </Button>
      </div>
    </div>
  )
}

function RecruiterChatScreen() {
  const msgs = [
    { from: "them", text: "Hi - I am interested in this role." },
    { from: "me", text: "Thanks for applying. Your background looks strong." },
    { from: "them", text: "Happy to share more detail on my projects." },
    { from: "me", text: "Can you do a technical interview Friday at 2pm?" },
    { from: "them", text: "Friday works." },
  ]
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="flex items-center gap-3 border-b border-border px-4 pb-3 pt-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-border bg-muted">
          <span className="font-heading text-sm font-bold text-muted-foreground">A</span>
        </div>
        <div className="flex-1">
          <p className="font-body text-xs font-bold text-foreground">Alex Chen · NUST</p>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-neutral-400" />
            <span className="font-data text-[9px] text-neutral-400">97% match · Online</span>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-border bg-muted px-2 py-1">
          <Star className="h-3 w-3 text-primary" />
          <span className="font-data text-[9px] text-foreground">Top</span>
        </div>
      </div>
      <div className="flex-1 px-3 py-3 space-y-2 overflow-hidden flex flex-col justify-end">
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex items-end gap-2", m.from === "me" ? "justify-end" : "justify-start")}>
            {m.from === "them" && (
              <div className="w-5 h-5 rounded-full bg-white0/20 flex items-center justify-center shrink-0 mb-0.5">
                <span className="font-heading font-bold text-[9px] text-neutral-400">A</span>
              </div>
            )}
            <div
              className={cn(
                "max-w-[78%] px-3 py-2 font-body text-[11px] leading-relaxed",
                m.from === "me"
                  ? "rounded-2xl rounded-br-sm bg-primary text-primary-foreground shadow-sm"
                  : "rounded-2xl rounded-bl-sm border border-border bg-muted text-foreground"
              )}
            >
              {m.text}
            </div>
          </div>
        ))}
      </div>
      <div className="px-3 pb-6 pt-2">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2.5">
          <span className="flex-1 font-body text-[11px] text-muted-foreground">Message…</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Send className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Same grid as Discover desktop: `lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]` */
function DesktopDiscoverSplit({
  variant,
  cardIdx,
  children,
}: {
  variant: "student" | "recruiter"
  cardIdx: number
  children: React.ReactNode
}) {
  const job = STUDENT_JOBS[cardIdx % STUDENT_JOBS.length]
  const cand = RECRUITER_CANDIDATES[cardIdx % RECRUITER_CANDIDATES.length]

  return (
    <div className="flex h-full min-h-0 w-full min-w-[660px]">
      <div className="flex h-full w-[380px] shrink-0 flex-col overflow-hidden border-r border-border bg-background">
        {children}
      </div>
      <div className="min-h-0 min-w-0 flex-1 basis-0 overflow-y-auto bg-muted/25 p-3 sm:p-4">
        {variant === "student" ? (
          <div className="flex h-full min-h-[12rem] flex-col overflow-hidden rounded-xl border border-border bg-card ring-1 ring-black/[0.04]">
            <div className="apple-vibrancy-header flex h-[7.5rem] shrink-0 items-end px-5 pb-4">
              <div className="min-w-0 pb-0.5">
                <h2 className="font-heading text-base font-semibold leading-snug tracking-tight text-white sm:text-lg">{job.title}</h2>
                <p className="mt-1 truncate font-body text-sm text-white/65">{job.company}</p>
                <p className="mt-0.5 font-body text-xs text-white/50">{job.type}</p>
              </div>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Compensation</p>
                <p className="font-body text-sm font-semibold text-foreground">{job.salary}</p>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Role</p>
                <ul className="space-y-1.5">
                  {job.perks.map((p) => (
                    <li key={p} className="flex items-start gap-2 font-body text-xs leading-relaxed text-muted-foreground">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary/70" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-[12rem] flex-col overflow-hidden rounded-xl border border-border bg-card ring-1 ring-black/[0.04]">
            <div className="apple-vibrancy-header flex h-28 shrink-0 items-end px-5 pb-4">
              <div className="flex min-w-0 items-end gap-3">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 font-heading text-lg font-bold text-white"
                  style={{ background: `${cand.accent}44` }}
                >
                  {cand.name[0]}
                </div>
                <div className="min-w-0 pb-0.5">
                  <h2 className="truncate font-heading text-base font-semibold text-white sm:text-lg">{cand.name}</h2>
                  <p className="truncate font-body text-sm text-white/65">{cand.university}</p>
                  <p className="mt-0.5 font-body text-xs text-white/50">
                    {cand.degree} · {cand.grad}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">About</p>
                <p className="font-body text-xs leading-relaxed text-muted-foreground">{cand.highlight}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cand.skills.map((s) => (
                  <span key={s} className="rounded-full border border-border bg-muted/50 px-2 py-0.5 font-data text-[10px] text-foreground">
                    {s}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { l: "GPA", v: cand.gpa },
                  { l: "Projects", v: String(cand.projects) },
                  { l: "Match", v: `${cand.match}%` },
                ].map(({ l, v }) => (
                  <div key={l} className="rounded-lg border border-border bg-muted/40 py-2 text-center">
                    <p className="font-heading text-sm font-bold text-foreground">{v}</p>
                    <p className="font-data text-[9px] text-muted-foreground">{l}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────
   ProductDemo - role-aware
───────────────────────────────────────────── */
const STUDENT_SCREENS = [
  { tag: "Apply", label: "Job feed" },
  { tag: "Match", label: "Mutual match" },
  { tag: "Messages", label: "Recruiter chat" },
  { tag: "Profile", label: "Your profile" },
]
const RECRUITER_SCREENS = [
  { tag: "Review", label: "Candidate feed" },
  { tag: "Match", label: "Mutual match" },
  { tag: "Pipeline", label: "Pipeline" },
  { tag: "Messages", label: "Candidate chat" },
]
const STUDENT_FEATURES = [
  { icon: Briefcase, text: "Browse and apply to roles" },
  { icon: Handshake, text: "Alerts when interest is mutual" },
  { icon: MessageCircle, text: "Message recruiters in the app" },
  { icon: TrendingUp, text: "See activity on your profile" },
]
const RECRUITER_FEATURES = [
  { icon: Users, text: "Review students in a swipe feed" },
  { icon: Handshake, text: "Notifications for mutual matches" },
  { icon: ChevronRight, text: "Track candidates in a pipeline" },
  { icon: MessageCircle, text: "Message candidates in the app" },
]

function ProductDemo({ role }: { role: UserRole | null }) {
  const isRecruiter = role === "recruiter"
  const screens = isRecruiter ? RECRUITER_SCREENS : STUDENT_SCREENS
  const features = isRecruiter ? RECRUITER_FEATURES : STUDENT_FEATURES

  const [screenIdx, setScreenIdx] = useState(0)
  const [cardIdx, setCardIdx] = useState(0)
  const [visible, setVisible] = useState(true)
  const [animating, setAnimating] = useState(false)

  const goTo = useCallback((next: number) => {
    setAnimating(true)
    setVisible(false)
    setTimeout(() => { setScreenIdx(next % screens.length); setVisible(true); setAnimating(false) }, 300)
  }, [screens.length])

  useEffect(() => {
    const t = setInterval(() => {
      setVisible(false)
      setTimeout(() => {
        setScreenIdx(p => (p + 1) % screens.length)
        setCardIdx(p => (p + 1) % (isRecruiter ? RECRUITER_CANDIDATES.length : STUDENT_JOBS.length))
        setVisible(true)
      }, 300)
    }, 3800)
    return () => clearInterval(t)
  }, [screens.length, isRecruiter])

  const screen = screens[screenIdx]

  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto overflow-x-hidden px-4 py-8 sm:px-6 lg:gap-7 lg:py-10 xl:px-10">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-primary/[0.04] via-transparent to-transparent" />

      {/* Screen label */}
      <div className="relative z-10 w-full max-w-[1728px] space-y-1 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/[0.06] px-3 py-1">
          <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
          <span className="text-xs font-medium text-primary">{screen.tag}</span>
          <span className="text-muted-foreground/40" aria-hidden>
            ·
          </span>
          <span className="font-body text-[10px] text-muted-foreground">{screen.label}</span>
        </div>
      </div>

      {/* Browser preview - max width matches (main) layout shell */}
      <div
        className={cn(
          "relative z-10 w-full max-w-[1728px] transition-[opacity,transform] duration-300 ease-out",
          visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        )}
      >
        <BrowserFrame>
          {isRecruiter ? (
            <>
              {screenIdx === 0 && (
                <DesktopDiscoverSplit variant="recruiter" cardIdx={cardIdx}>
                  <RecruiterSwipeScreen cardIdx={cardIdx} />
                </DesktopDiscoverSplit>
              )}
              {screenIdx === 1 && <RecruiterMatchScreen />}
              {screenIdx === 2 && <RecruiterPipelineScreen />}
              {screenIdx === 3 && <RecruiterChatScreen />}
            </>
          ) : (
            <>
              {screenIdx === 0 && (
                <DesktopDiscoverSplit variant="student" cardIdx={cardIdx}>
                  <StudentSwipeScreen cardIdx={cardIdx} />
                </DesktopDiscoverSplit>
              )}
              {screenIdx === 1 && <StudentMatchScreen />}
              {screenIdx === 2 && <StudentChatScreen />}
              {screenIdx === 3 && <StudentProfileScreen />}
            </>
          )}
        </BrowserFrame>
      </div>

      {/* Dot nav */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5">
        {screens.map((_, i) => (
          <Button
            key={i}
            type="button"
            variant="ghost"
            onClick={() => goTo(i)}
            disabled={animating}
            className={cn(
              "h-auto min-h-0 rounded-full p-0 transition-all duration-300 hover:bg-transparent",
              i === screenIdx ? "h-1.5 w-5 bg-primary" : "h-1.5 w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50"
            )}
            aria-label={`Preview slide ${i + 1}`}
          />
        ))}
      </div>

      {/* Feature list */}
      <div className="relative z-10 w-full max-w-[1728px] space-y-1.5 pb-4 sm:max-w-xl">
        {features.map(({ icon: Icon, text }, i) => (
          <div
            key={text}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all duration-300",
              i === screenIdx ? "border-primary/20 bg-card shadow-sm" : "border-transparent bg-transparent"
            )}
          >
            <div
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-300",
                i === screenIdx ? "bg-primary/10" : "bg-muted/50"
              )}
            >
              <Icon className={cn("h-3.5 w-3.5", i === screenIdx ? "text-primary" : "text-muted-foreground")} />
            </div>
            <span className={cn("font-body text-xs", i === screenIdx ? "font-medium text-foreground" : "text-muted-foreground")}>{text}</span>
            {i === screenIdx && <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-primary" />}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────
   Micro helpers
───────────────────────────────────────────── */
const inputFieldClass =
  "h-10 rounded-xl border-border px-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-ring/40"
const textareaFieldClass =
  "min-h-[100px] resize-none rounded-xl border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-ring/40"
const labelClass = "mb-1.5 block text-sm font-semibold text-sj-ink"

function HelpText({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <div className="mt-1.5 flex items-start gap-1.5">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
      <p id={id} className="font-body text-[11px] leading-relaxed text-muted-foreground">{children}</p>
    </div>
  )
}

function StudentHelp({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <p id={id} className="mt-1.5 text-[0.8125rem] leading-relaxed text-sj-muted">
      {children}
    </p>
  )
}

/** Beside the student steps: the card employers get, filled in as the student types. */
function StudentPreview({
  name,
  photo,
  bio,
  degree,
  school,
  year,
  skills,
}: {
  name: string
  photo: string | null
  bio: string
  degree: string
  school: string
  year: string
  skills: string[]
}) {
  const line = [degree, school, year].map((part) => part.trim()).filter(Boolean).join(" · ")
  return (
    <aside aria-labelledby="student-preview-heading" className="min-w-0 space-y-3 lg:sticky lg:top-8 lg:self-start">
      <h2 id="student-preview-heading" className="text-sm font-semibold text-sj-muted">
        What employers will see
      </h2>
      <div className="space-y-3.5 rounded-2xl border border-sj-line bg-white p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sj-lav font-bold text-sj-violet-deep">
            {photo ? <img src={photo} alt="" className="size-full object-cover" /> : getInitials(name || "You")}
          </span>
          <span className="min-w-0">
            <span className="block break-words font-bold text-sj-ink">{name || "Your name"}</span>
            <span className="block break-words text-[0.8125rem] text-sj-muted">{line || "Your degree, school and finish year"}</span>
          </span>
        </div>
        {bio.trim() ? <p className="line-clamp-4 break-words text-sm leading-relaxed text-sj-ink-2">{bio}</p> : null}
        {skills.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {skills.map((skill) => (
              <li key={skill} className="max-w-full break-words rounded-full border border-sj-line px-2.5 py-1 text-[0.8125rem] text-sj-ink-2">
                {skill}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.8125rem] text-sj-muted">Your skills show here once you pick them.</p>
        )}
        <p className="text-[0.8125rem] text-sj-muted">Employers can’t see your phone or email until you match.</p>
      </div>
    </aside>
  )
}

/** Recruiter steps only. Students get StudentPreview instead. */
function OnboardingGuidancePanel({ step, totalSteps }: { step: number; totalSteps: number }) {
  const roleTips = [
    "Company summary should explain mission and hiring style.",
    "Hiring focus should name exact roles and seniority.",
    "Use a professional intro video only if it adds value.",
  ]
  const nextUp = ["Candidate feed in Discover", "Mutual matches", "Pipeline and chat workflows"]

  return (
    <aside className="hidden w-full lg:flex lg:w-1/2">
      <div className="w-full border-l border-border bg-muted/20 px-8 py-10 xl:px-12">
        <div className="mx-auto max-w-xl space-y-5">
          <Card className="rounded-2xl border-border bg-card">
            <CardContent className="space-y-3 p-6">
              <p className="text-xs text-muted-foreground">
                Onboarding guidance
              </p>
              <h3 className="font-heading text-xl font-semibold text-foreground">
                Step {step + 1} of {totalSteps}
              </h3>
              <p className="font-body text-sm leading-relaxed text-muted-foreground">
                Complete this form carefully. Higher quality details improve matching and trust in the first session.
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border bg-card">
            <CardContent className="space-y-3 p-6">
              <p className="text-xs text-muted-foreground">Quality tips</p>
              <div className="space-y-2">
                {roleTips.map((tip) => (
                  <div key={tip} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                    <p className="font-body text-sm text-muted-foreground">{tip}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border bg-card">
            <CardContent className="space-y-3 p-6">
              <p className="text-xs text-muted-foreground">What happens next</p>
              <div className="space-y-2">
                {nextUp.map((item) => (
                  <Badge key={item} variant="secondary" className="mr-2 rounded-full px-3 py-1 text-xs font-normal">
                    {item}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </aside>
  )
}

/* ─────────────────────────────────────────────
   Main page
───────────────────────────────────────────── */
/** Starts the Loops welcome email; keepalive lets it finish while the page navigates away. */
function sendWelcome() {
  fetch("/api/welcome", { method: "POST", keepalive: true }).catch(() => undefined)
}

export default function OnboardingPage() {
  const [role, setRole] = useState<UserRole | null>(null)
  const [step, setStep] = useState(0)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [stepError, setStepError] = useState<string | null>(null)
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({})
  const [attemptedStep, setAttemptedStep] = useState<number | null>(null)
  const [draftUserId, setDraftUserId] = useState<string | null>(null)
  const [draftReady, setDraftReady] = useState(false)

  /* Student fields */
  /** Shown in the preview only; the name itself is set at sign-up. */
  const [displayName, setDisplayName] = useState("")
  const [bio, setBio] = useState("")
  const [phone, setPhone] = useState("")
  const [personalEmail, setPersonalEmail] = useState("")
  const [gender, setGender] = useState("")
  const [university, setUniversity] = useState("")
  const [campusLocked, setCampusLocked] = useState(false)
  const [campusStudentId, setCampusStudentId] = useState("")
  const [iobmCollegeId, setIobmCollegeId] = useState<IobmCollegeId | "">("")
  const [degree, setDegree] = useState("")
  const [graduationYear, setGraduationYear] = useState("")
  const [institutionType, setInstitutionType] = useState<"university" | "college">("university")
  const [stillEnrolled, setStillEnrolled] = useState(false)
  const [currentSemester, setCurrentSemester] = useState("")
  const [cgpa, setCgpa] = useState("")
  const [isAlumni, setIsAlumni] = useState(false)
  const [mentorshipOptIn, setMentorshipOptIn] = useState(false)
  const [skills, setSkills] = useState<string[]>([])
  const [skillInput, setSkillInput] = useState("")
  const [tools, setTools] = useState<string[]>([])
  const [preferredCategories, setPreferredCategories] = useState<string[]>([])
  const [career, setCareer] = useState<CareerHistory>({ work: [], projects: [], certifications: [] })
  const [careerDirty, setCareerDirty] = useState(false)
  const [linkedinUrl, setLinkedinUrl] = useState("")
  const [githubUrl, setGithubUrl] = useState("")
  const [portfolioUrl, setPortfolioUrl] = useState("")
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [existingResumeUrl, setExistingResumeUrl] = useState<string | null>(null)
  const [profileVideoFile, setProfileVideoFile] = useState<File | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)

  /* Recruiter fields */
  const [companyName, setCompanyName] = useState("")
  const [companyDescription, setCompanyDescription] = useState("")
  const [hiringFocus, setHiringFocus] = useState("")
  const [websiteUrl, setWebsiteUrl] = useState("")
  const [employeeCount, setEmployeeCount] = useState("")
  const [industry, setIndustry] = useState("")
  const [calendlyUrl, setCalendlyUrl] = useState("")

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { window.location.href = "/login"; return }

      const pendingRole = localStorage.getItem("pending_role") as UserRole | null
      const pendingUniversity = localStorage.getItem("pending_university") || ""
      const metaRole = user.user_metadata?.role as UserRole | undefined
      const iobmSso =
        localStorage.getItem("pending_sso") === "iobm" ||
        user.user_metadata?.sso === "iobm" ||
        pendingUniversity === IOBM_UNIVERSITY_NAME
      if (localStorage.getItem("pending_alumni") === "1" || user.user_metadata?.alumni === true) {
        setIsAlumni(true)
        setStillEnrolled(false)
        localStorage.removeItem("pending_alumni")
      }
      const { data: existingProfile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
      if (existingProfile?.role === "admin") {
        localStorage.removeItem("pending_role")
        localStorage.removeItem("pending_university")
        localStorage.removeItem("pending_staff_role")
        window.location.href = "/admin/users"
        return
      }
      if (existingProfile?.role === "university") {
        localStorage.removeItem("pending_role")
        localStorage.removeItem("pending_university")
        localStorage.removeItem("pending_staff_role")
        window.location.href = "/campus"
        return
      }
      // Stale university signup intent — ignore for established student/recruiter accounts.
      if (
        (pendingRole === "university" || metaRole === "university") &&
        existingProfile?.role !== "student" &&
        existingProfile?.role !== "recruiter"
      ) {
        localStorage.removeItem("pending_role")
        localStorage.removeItem("pending_university")
        localStorage.removeItem("pending_staff_role")
        window.location.href = "/campus"
        return
      }
      // Signup intent / metadata must beat a trigger-default student profile.
      const { data: recruiterRow } = await supabase
        .from("recruiter_profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle()
      let resolvedRole: UserRole | null = null
      const intentRecruiter = pendingRole === "recruiter" || metaRole === "recruiter"
      const intentStudent = pendingRole === "student" || metaRole === "student"

      if (recruiterRow || intentRecruiter) {
        resolvedRole = "recruiter"
        if (existingProfile?.role !== "recruiter") {
          await supabase.from("profiles").upsert({ id: user.id, role: "recruiter" }, { onConflict: "id" })
        }
      } else if (existingProfile?.role === "recruiter") {
        resolvedRole = "recruiter"
      } else if (intentStudent) {
        resolvedRole = "student"
        if (existingProfile?.role !== "student") {
          await supabase.from("profiles").upsert({ id: user.id, role: "student" }, { onConflict: "id" })
        }
      } else if (existingProfile?.role === "student") {
        resolvedRole = "student"
      } else {
        resolvedRole = "student"
      }
      localStorage.removeItem("pending_role")
      localStorage.removeItem("pending_university")
      localStorage.removeItem("pending_staff_role")
      setRole(resolvedRole)

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, bio, avatar_url, cover_url")
        .eq("id", user.id)
        .maybeSingle()
      const metaName = user.user_metadata?.full_name ?? user.user_metadata?.name
      setDisplayName(profile?.full_name || (typeof metaName === "string" ? metaName : ""))
      if (profile?.bio) setBio(profile.bio)
      if (profile?.avatar_url) setAvatarPreview(profile.avatar_url)
      if (profile?.cover_url) setCoverPreview(profile.cover_url)

      // Contact details: profile columns when present, auth metadata otherwise.
      const metadata = user.user_metadata as Record<string, unknown> | null
      const metaContact = contactFromMetadata(metadata)
      if (metaContact.phone) setPhone(metaContact.phone)
      if (metaContact.personalEmail) setPersonalEmail(metaContact.personalEmail)
      const contactRes = await supabase
        .from("student_profiles")
        .select("phone, personal_email")
        .eq("id", user.id)
        .maybeSingle()
      if (!contactRes.error && contactRes.data) {
        const merged = mergeContact(contactRes.data as { phone?: unknown; personal_email?: unknown }, metadata)
        if (merged.phone) setPhone(merged.phone)
        if (merged.personalEmail) setPersonalEmail(merged.personalEmail)
      }

      void fetch("/api/profile/gender")
        .then((res) => (res.ok ? res.json() : null))
        .then((body: { gender?: string | null } | null) => {
          const saved = normalizeGender(body?.gender)
          if (saved) setGender((current) => current || saved)
        })
        .catch(() => undefined)

      let studentRes = await supabase
        .from("student_profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle()
      if (studentRes.error) {
        studentRes = await supabase
          .from("student_profiles")
          .select("university, degree, graduation_year, institution_type, still_enrolled, current_semester, skills, preferred_job_categories, linkedin_url, github_url, portfolio_url, resume_url")
          .eq("id", user.id)
          .maybeSingle()
      }
      const student = studentRes.data as
        | (Record<string, any> & {
            cgpa?: number | null
            is_alumni?: boolean | null
            mentorship_opt_in?: boolean | null
            college?: string | null
            campus_student_id?: string | null
          })
        | null
      if (student) {
        if (student.cgpa !== null && student.cgpa !== undefined) setCgpa(Number(student.cgpa).toFixed(2))
        if (student.is_alumni === true) setIsAlumni(true)
        if (student.mentorship_opt_in === true) setMentorshipOptIn(true)
        if (student.university) setUniversity(student.university)
        if (student.degree) setDegree(student.degree)
        if (student.campus_student_id) setCampusStudentId(String(student.campus_student_id))
        if (student.graduation_year) setGraduationYear(String(student.graduation_year))
        if (student.institution_type === "college" || student.institution_type === "university") {
          setInstitutionType(student.institution_type)
        }
        if (typeof student.still_enrolled === "boolean") setStillEnrolled(student.still_enrolled)
        if (student.current_semester) setCurrentSemester(String(student.current_semester))
        if (student.skills?.length) setSkills(student.skills)
        if (Array.isArray(student.tools) && student.tools.length) setTools(student.tools)
        if (student.preferred_job_categories?.length) setPreferredCategories(student.preferred_job_categories)
        if (student.linkedin_url) setLinkedinUrl(student.linkedin_url)
        if (student.github_url) setGithubUrl(student.github_url)
        if (student.portfolio_url) setPortfolioUrl(student.portfolio_url)
        if (student.resume_url) setExistingResumeUrl(student.resume_url)
        setCareer(parseCareerHistory(student as { work_history?: unknown; projects?: unknown; certifications?: unknown }))
        const collegeFromName = iobmCollegeByName(student.college)
        const collegeFromProgram = iobmCollegeIdForProgram(student.degree)
        if (collegeFromName) setIobmCollegeId(collegeFromName.id)
        else if (collegeFromProgram) setIobmCollegeId(collegeFromProgram)
      }
      if (iobmSso || student?.university === IOBM_UNIVERSITY_NAME) {
        setUniversity(IOBM_UNIVERSITY_NAME)
        setCampusLocked(true)
        setInstitutionType("university")
      }

      const { data: recruiter } = await supabase
        .from("recruiter_profiles")
        .select("company_name, description, hiring_focus, website_url, employee_count, industry, calendly_url")
        .eq("id", user.id)
        .maybeSingle()
      if (recruiter) {
        if (recruiter.company_name) setCompanyName(recruiter.company_name)
        if (recruiter.description) setCompanyDescription(recruiter.description)
        if (recruiter.hiring_focus) setHiringFocus(recruiter.hiring_focus)
        if (recruiter.website_url) setWebsiteUrl(recruiter.website_url)
        if (recruiter.employee_count) setEmployeeCount(recruiter.employee_count)
        if (recruiter.industry) setIndustry(recruiter.industry)
        if (recruiter.calendly_url) setCalendlyUrl(recruiter.calendly_url)
      }

      if (resolvedRole === "student") {
        try {
          const rawDraft = window.sessionStorage.getItem(`${STUDENT_DRAFT_PREFIX}${user.id}`)
          if (rawDraft) {
            const draft: unknown = JSON.parse(rawDraft)
            if (!isRecord(draft) || draft.version !== 1) {
              throw new Error("Unrecognized student onboarding draft.")
            }

            if (typeof draft.step === "number" && Number.isInteger(draft.step) && draft.step >= 0 && draft.step < STEPS_STUDENT.length) {
              setStep(draft.step)
            }
            if (typeof draft.bio === "string") setBio(draft.bio)
            if (typeof draft.phone === "string") setPhone(draft.phone)
            if (typeof draft.personalEmail === "string") setPersonalEmail(draft.personalEmail)
            if (normalizeGender(draft.gender)) setGender(normalizeGender(draft.gender)!)
            if (typeof draft.university === "string") setUniversity(draft.university)
            if (typeof draft.campusStudentId === "string") setCampusStudentId(draft.campusStudentId)
            const draftCollege = IOBM_COLLEGES.find((college) => college.id === draft.iobmCollegeId)
            if (draftCollege) setIobmCollegeId(draftCollege.id)
            if (typeof draft.degree === "string") setDegree(draft.degree)
            if (typeof draft.graduationYear === "string") setGraduationYear(draft.graduationYear)
            if (draft.institutionType === "university" || draft.institutionType === "college") {
              setInstitutionType(draft.institutionType)
            }
            if (typeof draft.stillEnrolled === "boolean") setStillEnrolled(draft.stillEnrolled)
            if (typeof draft.currentSemester === "string") setCurrentSemester(draft.currentSemester)
            if (typeof draft.cgpa === "string") setCgpa(draft.cgpa)
            if (typeof draft.isAlumni === "boolean") setIsAlumni(draft.isAlumni)
            if (typeof draft.mentorshipOptIn === "boolean") setMentorshipOptIn(draft.mentorshipOptIn)
            if (Array.isArray(draft.skills) && draft.skills.every((item) => typeof item === "string")) {
              setSkills(draft.skills)
            }
            if (typeof draft.skillInput === "string") setSkillInput(draft.skillInput)
            if (Array.isArray(draft.tools) && draft.tools.every((item) => typeof item === "string")) {
              setTools(draft.tools)
            }
            if (
              Array.isArray(draft.preferredCategories) &&
              draft.preferredCategories.every((item) => typeof item === "string")
            ) {
              setPreferredCategories(draft.preferredCategories)
            }
            if (isRecord(draft.career)) {
              setCareer(
                parseCareerHistory({
                  work_history: draft.career.work,
                  projects: draft.career.projects,
                  certifications: draft.career.certifications,
                })
              )
            }
            if (typeof draft.careerDirty === "boolean") setCareerDirty(draft.careerDirty)
            if (typeof draft.linkedinUrl === "string") setLinkedinUrl(draft.linkedinUrl)
            if (typeof draft.githubUrl === "string") setGithubUrl(draft.githubUrl)
            if (typeof draft.portfolioUrl === "string") setPortfolioUrl(draft.portfolioUrl)
            if (typeof draft.existingResumeUrl === "string") setExistingResumeUrl(draft.existingResumeUrl)
            if (typeof draft.avatarPreview === "string" && !draft.avatarPreview.startsWith("blob:")) {
              setAvatarPreview(draft.avatarPreview)
            }
            if (typeof draft.coverPreview === "string" && !draft.coverPreview.startsWith("blob:")) {
              setCoverPreview(draft.coverPreview)
            }
          }
        } catch (error) {
          console.error("Could not restore the student onboarding draft.", error)
        }
        setDraftUserId(user.id)
        setDraftReady(true)
      }
    })
  }, [])

  useEffect(() => {
    if (!draftReady || role !== "student" || !draftUserId) return

    const draft = {
      version: 1,
      step,
      bio,
      phone,
      personalEmail,
      gender,
      university,
      campusStudentId,
      iobmCollegeId,
      degree,
      graduationYear,
      institutionType,
      stillEnrolled,
      currentSemester,
      cgpa,
      isAlumni,
      mentorshipOptIn,
      skills,
      skillInput,
      tools,
      preferredCategories,
      career,
      careerDirty,
      linkedinUrl,
      githubUrl,
      portfolioUrl,
      existingResumeUrl,
      avatarPreview: avatarPreview?.startsWith("blob:") ? null : avatarPreview,
      coverPreview: coverPreview?.startsWith("blob:") ? null : coverPreview,
    }

    try {
      window.sessionStorage.setItem(`${STUDENT_DRAFT_PREFIX}${draftUserId}`, JSON.stringify(draft))
    } catch (error) {
      console.error("Could not save the student onboarding draft.", error)
    }
  }, [
    avatarPreview,
    bio,
    campusStudentId,
    coverPreview,
    career,
    careerDirty,
    cgpa,
    draftReady,
    draftUserId,
    degree,
    existingResumeUrl,
    graduationYear,
    githubUrl,
    institutionType,
    isAlumni,
    iobmCollegeId,
    linkedinUrl,
    mentorshipOptIn,
    personalEmail,
    gender,
    phone,
    portfolioUrl,
    preferredCategories,
    role,
    skillInput,
    skills,
    tools,
    step,
    stillEnrolled,
    currentSemester,
    university,
  ])

  useEffect(() => {
    const objectUrls = [avatarPreview, coverPreview].filter(
      (url): url is string => Boolean(url?.startsWith("blob:"))
    )
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url))
  }, [avatarPreview, coverPreview])

  const addSkill = (skill: string) => {
    const s = skill.trim()
    if (s && !skills.includes(s) && skills.length < 20) setSkills([...skills, s])
    setSkillInput("")
  }

  const uploadFile = async (file: File, bucket: string, path: string) => {
    const supabase = createClient()
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: true,
      contentType: file.type || undefined,
    })
    if (error) throw error
    if (bucket === "resumes") return path
    const { data } = supabase.storage.from(bucket).getPublicUrl(path)
    return data.publicUrl
  }

  const isValidHttpUrl = (value: string) => {
    if (!value.trim()) return true
    try {
      const url = new URL(value)
      return url.protocol === "http:" || url.protocol === "https:"
    } catch {
      return false
    }
  }
  const isLinkedInUrl = (value: string) => {
    if (!value.trim()) return false
    try {
      const url = new URL(value)
      return (url.protocol === "http:" || url.protocol === "https:") && /(^|\.)linkedin\.com$/i.test(url.hostname)
    } catch {
      return false
    }
  }

  const showFieldError = (field: string) => touchedFields[field] || attemptedStep === step
  const markFieldTouched = (field: string) => setTouchedFields((previous) => ({ ...previous, [field]: true }))
  const phoneError = !phone.trim()
    ? "Phone number is required."
    : !isValidPhone(phone)
      ? "Enter a valid phone number."
      : null
  const personalEmailError = !personalEmail.trim()
    ? "Personal email is required."
    : !isValidPersonalEmail(personalEmail)
      ? "Enter a valid personal email."
      : null
  const genderError = !gender ? "Select an option." : null
  const resumeError = !resumeFile && !existingResumeUrl ? "Upload your CV as a PDF." : null
  const universityError = !university.trim() ? "University or institution is required." : null
  const studentIdError = !isValidIobmStudentId(campusStudentId) ? "Enter a valid student ID." : null
  const collegeError = !iobmCollegeId ? "Select your college." : null
  const programError =
    campusLocked && (!iobmCollegeId || !iobmProgramsForCollege(iobmCollegeId).includes(degree.trim()))
      ? "Select a program for your college."
      : null
  const degreeError = degree.trim().length <= 1 ? "Degree and field of study are required." : null
  const graduationYearError = !graduationYear ? "Graduation year is required." : null
  const skillsError = skills.length < 3 ? "Add at least 3 skills." : null
  const categoriesError = preferredCategories.length < 1 ? "Select at least one job category." : null
  const linkedinError = !isLinkedInUrl(linkedinUrl)
    ? linkedinUrl.trim()
      ? "Enter a valid LinkedIn URL."
      : "LinkedIn URL is required."
    : null
  const githubError = githubUrl.trim() && !isValidHttpUrl(githubUrl) ? "Enter a valid URL." : null
  const portfolioError =
    portfolioUrl.trim() && !isValidHttpUrl(portfolioUrl) ? "Enter a valid URL." : null

  // Recruiter steps only. Students see their errors beside each field and a live preview.
  const stepChecklist = (() => {
    if (step === 0) {
      return [
        { label: "Company name entered", done: companyName.trim().length > 1 },
        { label: "Description has enough detail", done: companyDescription.trim().length >= 30 },
        { label: "Website URL is valid", done: isValidHttpUrl(websiteUrl) },
      ]
    }
    return [
      { label: "Hiring focus defined", done: hiringFocus.trim().length >= 10 },
      { label: "Recruiter bio added", done: bio.trim().length >= 20 },
    ]
  })()

  const canProceed = () => {
    setStepError(null)
    setAttemptedStep(step)
    if (role === "student") {
      if (step === 0) {
        const contactError = contactIssues({ phone, personalEmail })
        if (contactError) {
          setStepError(contactError)
          return false
        }
        if (!gender) {
          setStepError("Select your gender. Your career office requires it on every student profile.")
          return false
        }
      }
      if (step === 1) {
        if (!university.trim() || !degree.trim() || !graduationYear) {
          setStepError("Please complete your university, degree, and graduation year.")
          return false
        }
        if (campusLocked) {
          if (!isValidIobmStudentId(campusStudentId)) {
            setStepError(`Enter your student ID as ${IOBM_STUDENT_ID_PLACEHOLDER}.`)
            return false
          }
          if (!iobmCollegeId) {
            setStepError("Select your IoBM college.")
            return false
          }
          const programs = iobmProgramsForCollege(iobmCollegeId)
          if (!programs.includes(degree.trim())) {
            setStepError("Select your program from the list for your college.")
            return false
          }
        }
      }
      if (step === 2) {
        const invalid = validateWorkHistory(career.work)
        if (invalid) {
          setStepError(invalid)
          return false
        }
      }
      if (step === 3) {
        if (skills.length < 3) {
          setStepError("Add at least 3 skills so matching works properly.")
          return false
        }
        if (preferredCategories.length < 1) {
          setStepError("Select at least one preferred job category.")
          return false
        }
      }
      if (step === 4) {
        if (!isLinkedInUrl(linkedinUrl)) {
          setStepError("Add your LinkedIn profile URL (e.g. https://linkedin.com/in/your-name). It’s required.")
          return false
        }
        if (![linkedinUrl, githubUrl, portfolioUrl].every(isValidHttpUrl)) {
          setStepError("Please use valid URLs starting with http:// or https://.")
          return false
        }
        if (!resumeFile && !existingResumeUrl) {
          setStepError("Upload your CV (PDF). It’s required to apply to jobs.")
          return false
        }
        if (resumeFile && resumeFile.size > 10 * 1024 * 1024) {
          setStepError("Your CV must be 10 MB or smaller.")
          return false
        }
      }
    }

    if (role === "recruiter") {
      if (step === 0) {
        if (!companyName.trim()) {
          setStepError("Company name is required to continue.")
          return false
        }
        if (companyDescription.trim().length < 30) {
          setStepError("Add at least 30 characters in company description.")
          return false
        }
        if (!isValidHttpUrl(websiteUrl)) {
          setStepError("Please enter a valid website URL.")
          return false
        }
      }
      if (step === 1 && hiringFocus.trim().length < 10) {
        setStepError("Hiring focus should be at least 10 characters.")
        return false
      }
    }
    return true
  }

  const handleComplete = async () => {
    if (!canProceed()) return
    setLoading(true)
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    try {
      let avatarUrl: string | undefined
      if (avatarFile) { setUploading(true); avatarUrl = await uploadFile(avatarFile, "avatars", profileMediaPath(user.id, "avatar")); setUploading(false) }

      let coverUrl: string | undefined
      if (coverFile) { setUploading(true); coverUrl = await uploadFile(coverFile, "avatars", profileMediaPath(user.id, "cover")); setUploading(false) }

      let profileVideoUrl: string | undefined
      if (profileVideoFile) {
        setUploading(true)
        const ext = profileVideoFile.name.split(".").pop()?.toLowerCase() || "mp4"
        profileVideoUrl = await uploadFile(profileVideoFile, "profile-videos", `${user.id}/video.${ext}`)
        setUploading(false)
      }

      const profileUpdate = onboardingProfileUpdate({ bio, avatarUrl, coverUrl, profileVideoUrl })
      const { data: existingProfile, error: profileLookupError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle()
      if (profileLookupError) throw profileLookupError

      const profileSave = existingProfile
        ? await supabase
          .from("profiles")
          .update(profileUpdate)
          .eq("id", user.id)
          .select("id")
          .maybeSingle()
        : await supabase
          .from("profiles")
          .insert({
            id: user.id, role: role ?? "student",
            full_name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.email,
            ...profileUpdate,
          })
          .select("id")
          .maybeSingle()
      if (profileSave.error) throw profileSave.error
      if (!profileSave.data) throw new Error("Profile changes were not saved. Please try again.")

      if (role === "student") {
        if (gender) {
          const genderRes = await fetch("/api/profile/gender", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gender }),
          })
          if (!genderRes.ok) throw new Error("Couldn’t save your gender. Please try again.")
        }
        let resumeUrl: string | undefined
        if (resumeFile) resumeUrl = await uploadFile(resumeFile, "resumes", `${user.id}/${crypto.randomUUID()}.pdf`)
        else if (existingResumeUrl) resumeUrl = existingResumeUrl
        const iobmCollege = campusLocked ? iobmCollegeById(iobmCollegeId) : null
        const studentData: Record<string, unknown> = {
          id: user.id, university, degree,
          phone: phone.trim() || null,
          personal_email: personalEmail.trim() || null,
          graduation_year: graduationYear ? parseInt(graduationYear) : null,
          institution_type: campusLocked ? "university" : institutionType,
          still_enrolled: stillEnrolled,
          current_semester: stillEnrolled && currentSemester ? parseInt(currentSemester) : null,
          cgpa: cgpa.trim() ? Number(cgpa) : null,
          is_alumni: !stillEnrolled && isAlumni,
          mentorship_opt_in: !stillEnrolled && isAlumni && mentorshipOptIn,
          skills, tools, preferred_job_categories: preferredCategories,
          linkedin_url: linkedinUrl || null, github_url: githubUrl || null,
          portfolio_url: portfolioUrl || null, resume_url: resumeUrl || null,
        }
        if (campusLocked) {
          studentData.campus_student_id = normalizeIobmStudentId(campusStudentId)
          studentData.college = iobmCollege?.name ?? null
          studentData.department = iobmCollege?.shortName ?? null
        }
        if (careerDirty) {
          const serialized = serializeCareerHistory(career)
          studentData.work_history = serialized.work_history
          studentData.projects = serialized.projects
          studentData.certifications = serialized.certifications
        }
        let { data: updated, error: studentErr } = await supabase.from("student_profiles").update(studentData).eq("id", user.id).select()
        if (studentErr && /tools/i.test(studentErr.message)) {
          // Only the tools column is missing (before 20261217_doc_feedback.sql): keep everything else.
          delete studentData.tools
          const retry = await supabase.from("student_profiles").update(studentData).eq("id", user.id).select()
          updated = retry.data
          studentErr = retry.error
        }
        if (studentErr) {
          delete studentData.institution_type
          delete studentData.still_enrolled
          delete studentData.current_semester
          delete studentData.cgpa
          delete studentData.is_alumni
          delete studentData.mentorship_opt_in
          delete studentData.campus_student_id
          delete studentData.college
          delete studentData.department
          delete studentData.phone
          delete studentData.personal_email
          delete studentData.work_history
          delete studentData.projects
          delete studentData.certifications
          delete studentData.tools
          const retry = await supabase.from("student_profiles").update(studentData).eq("id", user.id).select()
          updated = retry.data
          studentErr = retry.error
        }
        if (!updated || updated.length === 0) {
          const insert = await supabase.from("student_profiles").insert(studentData)
          if (
            insert.error &&
            (studentData.institution_type ||
              studentData.phone ||
              studentData.personal_email ||
              studentData.still_enrolled ||
              studentData.current_semester ||
              studentData.cgpa !== undefined ||
              studentData.campus_student_id ||
              studentData.college)
          ) {
            delete studentData.institution_type
            delete studentData.still_enrolled
            delete studentData.current_semester
            delete studentData.cgpa
            delete studentData.is_alumni
            delete studentData.mentorship_opt_in
            delete studentData.campus_student_id
            delete studentData.college
            delete studentData.department
            delete studentData.phone
            delete studentData.personal_email
            delete studentData.work_history
            delete studentData.projects
            delete studentData.certifications
            delete studentData.tools
          delete studentData.tools
            await supabase.from("student_profiles").insert(studentData)
          }
        }
        await saveStudentContact(supabase, user.id, { phone, personalEmail })
        try {
          window.sessionStorage.removeItem(`${STUDENT_DRAFT_PREFIX}${user.id}`)
        } catch (error) {
          console.error("Could not clear the completed student onboarding draft.", error)
        }
        // Once setup is finished, later edits can never send the student back here.
        await supabase.auth.updateUser({ data: { onboarding_completed_at: new Date().toISOString() } }).catch(() => undefined)
        sendWelcome()
        window.location.href = "/dashboard"
      } else if (role === "recruiter") {
        const recruiterData: Record<string, unknown> = {
          id: user.id, company_name: companyName, description: companyDescription,
          hiring_focus: hiringFocus, website_url: websiteUrl || null,
          employee_count: employeeCount || null, industry: industry || null,
          calendly_url: normalizeCalendlyUrl(calendlyUrl) || null,
        }
        let { data: updated, error: recErr } = await supabase.from("recruiter_profiles").update(recruiterData).eq("id", user.id).select()
        if (recErr && recruiterData.calendly_url) {
          delete recruiterData.calendly_url
          const retry = await supabase.from("recruiter_profiles").update(recruiterData).eq("id", user.id).select()
          updated = retry.data
        }
        if (!updated || updated.length === 0) {
          const insert = await supabase.from("recruiter_profiles").insert(recruiterData)
          if (insert.error && (employeeCount || industry || recruiterData.calendly_url)) {
            delete recruiterData.employee_count
            delete recruiterData.industry
            delete recruiterData.calendly_url
            await supabase.from("recruiter_profiles").insert(recruiterData)
          }
        }
        const joined = await supabase.rpc("accept_company_invite")
        if (!isCompanySchemaMissing(joined.error)) {
          if (joined.error) {
            setStepError(joined.error.message)
            return
          }
          const joinedId = typeof joined.data === "string" ? joined.data : null
          if (!joinedId) {
            const created = await supabase.rpc("create_company", {
              p_name: companyName,
              p_description: companyDescription,
              p_website: websiteUrl || null,
              p_industry: industry || null,
              p_employee_count: employeeCount || null,
              p_hiring_focus: hiringFocus || null,
            })
            if (created.error && !isCompanySchemaMissing(created.error) && !/already belong/i.test(created.error.message)) {
              setStepError(created.error.message)
              return
            }
          }
        }
        sendWelcome()
        window.location.href =
          localStorage.getItem("pending_sso") === "iobm" || user.user_metadata?.sso === "iobm"
            ? "/partnerships"
            : // DEV-58: employers who chose Pro at signup go to checkout once their company exists.
              employerHomeAfterOnboarding(user.user_metadata?.plan_intent, "/company")
      }
    } catch (error) {
      console.error("Onboarding save failed:", error)
      setStepError(error instanceof Error ? error.message : "Something went wrong saving your profile. Please try again.")
    } finally {
      setLoading(false)
      setUploading(false)
    }
  }

  const steps = role === "student" ? STEPS_STUDENT : STEPS_RECRUITER
  const totalSteps = steps.length
  const progress = Math.round(((step + 1) / totalSteps) * 100)
  const currentStep = steps[step]
  const isStudent = role === "student"

  if (!role) {
    return (
      <div className="flex min-h-screen flex-col apple-grouped-bg px-6 py-14 text-foreground" role="status" aria-label="Loading onboarding">
        <div className="mx-auto w-full max-w-lg space-y-6">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-56 max-w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-11 w-full rounded-full" />
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-sj-page text-sj-ink">

      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title="Leave setup for now?"
        description="What you've entered is kept. You can finish your profile any time from Me."
        confirmLabel="Save and leave"
        cancelLabel="Keep going"
        onConfirm={async () => {
          const supabase = createClient()
          await supabase.auth.updateUser({ data: { onboarding_deferred_at: new Date().toISOString() } }).catch(() => undefined)
          window.location.href = "/dashboard"
        }}
      />

      {/* ── Top bar ── */}
      <header className="relative z-10 flex items-center justify-between gap-4 border-b border-sj-line bg-white px-4 py-3.5 sm:px-8">
        <Link
          href="/"
          aria-label="swypejobs home"
          className="min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => {
            event.preventDefault()
            setLeaveOpen(true)
          }}
        >
          <Logo size={22} />
        </Link>

        <button
          type="button"
          onClick={() => setLeaveOpen(true)}
          className="shrink-0 text-sm font-semibold text-sj-ink underline-offset-2 hover:underline"
        >
          Save and finish later
        </button>
      </header>

      {/* ── Main two-column layout ── */}
      <div
        className={cn(
          "relative z-10",
          isStudent
            ? "mx-auto grid w-full max-w-[1080px] flex-1 content-start gap-10 px-4 py-6 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
            : "flex flex-1 flex-col lg:flex-row"
        )}
      >

        {/* ──────── LEFT: Form (50%) ──────── */}
        <div
          className={
            isStudent
              ? "min-w-0"
              : "flex w-full flex-col justify-start px-4 py-5 sm:px-6 sm:py-8 lg:w-1/2 lg:justify-center lg:px-10 xl:px-12"
          }
        >
          <div className={isStudent ? "w-full" : "mx-auto w-full max-w-lg"}>
            {/* Step overview */}
            {isStudent ? (
              <div className="mb-6 space-y-5">
                <div className="space-y-2.5">
                  <p className="text-sm font-semibold text-sj-muted">
                    Step {step + 1} of {totalSteps}
                    {currentStep.required ? "" : " · optional"}
                  </p>
                  <div className="flex gap-1.5" aria-hidden>
                    {Array.from({ length: totalSteps }, (_, i) => (
                      <div key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= step ? "bg-sj-violet" : "bg-sj-line")} />
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h1 className="font-display text-[1.625rem] font-bold leading-[1.1] tracking-[-0.025em] text-sj-ink sm:text-[2rem]">
                    {currentStep.title}
                  </h1>
                  <p className="text-[0.9375rem] leading-relaxed text-sj-muted">{currentStep.description}</p>
                </div>
              </div>
            ) : (
            <div className="mb-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="text-[0.8125rem] font-medium text-sj-muted">
                    Step {step + 1} of {totalSteps} · {progress}% done
                  </p>
                  <h1 className="font-display text-[1.625rem] font-bold leading-[1.1] tracking-[-0.03em] text-sj-ink sm:text-[1.875rem]">
                    {currentStep.title}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {!currentStep.required ? (
                      <Badge variant="secondary" className="rounded-md px-2 py-0.5 text-xs font-medium">
                        Optional
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="rounded-md border-primary/20 bg-primary/5 px-2 py-0.5 text-xs font-medium text-primary"
                      >
                        Required
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-sj-muted">{currentStep.description}</p>
              <div className="flex gap-1.5" aria-hidden>
                {Array.from({ length: totalSteps }, (_, i) => (
                  <div
                    key={i}
                    className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= step ? "bg-sj-violet" : "bg-sj-line")}
                  />
                ))}
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    Step checklist
                  </p>
                  <p className="font-data text-[10px] text-muted-foreground">
                    {stepChecklist.filter((item) => item.done).length}/{stepChecklist.length}
                  </p>
                </div>
                <div className="space-y-1.5">
                  {stepChecklist.map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <span className={cn("h-1.5 w-1.5 rounded-full", item.done ? "bg-primary" : "bg-muted-foreground/40")} />
                      <span className={cn("font-body text-xs", item.done ? "text-foreground" : "text-muted-foreground")}>
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            )}

            <Card className={isStudent ? "rounded-none border-0 bg-transparent shadow-none" : "overflow-hidden rounded-2xl"}>
              <CardContent className={isStudent ? "space-y-5 p-0" : "space-y-5 px-5 pb-6 pt-6 sm:px-6"}>
              {/* ── STUDENT STEP 0: Photo & Bio ── */}
              {role === "student" && step === 0 && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label className={labelClass} htmlFor="student-phone">Phone (WhatsApp) <RequiredMark /></Label>
                      <Input
                        id="student-phone"
                        className={inputFieldClass}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="+92 300 1234567"
                        value={phone}
                        aria-required="true"
                        aria-invalid={showFieldError("phone") && Boolean(phoneError)}
                        aria-describedby={showFieldError("phone") && phoneError ? "student-phone-error student-phone-help" : "student-phone-help"}
                        onBlur={() => markFieldTouched("phone")}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                      {showFieldError("phone") && phoneError ? (
                        <p id="student-phone-error" role="alert" className="mt-1 text-xs text-destructive">{phoneError}</p>
                      ) : null}
                      <StudentHelp id="student-phone-help">Employers see it only after you match.</StudentHelp>
                    </div>
                    <div>
                      <Label className={labelClass} htmlFor="student-personal-email">Personal email <RequiredMark /></Label>
                      <Input
                        id="student-personal-email"
                        className={inputFieldClass}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="you@gmail.com"
                        value={personalEmail}
                        aria-required="true"
                        aria-invalid={showFieldError("personalEmail") && Boolean(personalEmailError)}
                        aria-describedby={showFieldError("personalEmail") && personalEmailError ? "student-email-error student-email-help" : "student-email-help"}
                        onBlur={() => markFieldTouched("personalEmail")}
                        onChange={(e) => setPersonalEmail(e.target.value)}
                      />
                      {showFieldError("personalEmail") && personalEmailError ? (
                        <p id="student-email-error" role="alert" className="mt-1 text-xs text-destructive">{personalEmailError}</p>
                      ) : null}
                      <StudentHelp id="student-email-help">The one you will keep for years, not your university inbox.</StudentHelp>
                    </div>
                    <div>
                      <Label className={labelClass} htmlFor="student-gender">Gender <RequiredMark /></Label>
                      <Select
                        value={gender}
                        onValueChange={(next) => {
                          setGender(next)
                          markFieldTouched("gender")
                        }}
                      >
                        <SelectTrigger
                          id="student-gender"
                          aria-required="true"
                          aria-invalid={showFieldError("gender") && Boolean(genderError)}
                          aria-describedby={showFieldError("gender") && genderError ? "student-gender-error student-gender-help" : "student-gender-help"}
                          onBlur={() => markFieldTouched("gender")}
                          className={cn(inputFieldClass, "w-full justify-between pr-3")}
                        >
                          <SelectValue placeholder="Select…" />
                        </SelectTrigger>
                        <SelectContent>
                          {GENDER_OPTIONS.map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {showFieldError("gender") && genderError ? (
                        <p id="student-gender-error" role="alert" className="mt-1 text-xs text-destructive">{genderError}</p>
                      ) : null}
                      <StudentHelp id="student-gender-help">Required by your career office for reporting. Only shown to employers if a role is limited by gender.</StudentHelp>
                    </div>
                  </div>
                  <div>
                    <Label className={labelClass}>Profile photo (optional)</Label>
                    <label className="group relative mt-1.5 flex cursor-pointer flex-col items-center gap-4 rounded-2xl border-2 border-dashed border-border bg-muted/30 p-5 transition-colors hover:border-primary/30 hover:bg-sj-lav-2 sm:flex-row sm:items-center sm:gap-5">
                      <div className="relative shrink-0">
                        <div className="flex size-24 aspect-square shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-border bg-background">
                          {avatarPreview ? (
                            <img src={avatarPreview} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <ImageIcon className="h-9 w-9 text-muted-foreground/80" />
                          )}
                        </div>
                        <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card transition-transform group-hover:scale-105">
                          <Plus className="h-4 w-4" />
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) {
                              setAvatarFile(f)
                              setAvatarPreview(URL.createObjectURL(f))
                            }
                          }}
                        />
                      </div>
                      <div className="min-w-0 flex-1 text-center sm:text-left">
                        <p className="font-body text-sm font-semibold text-foreground">Tap to upload</p>
                        <p className="mt-1 font-body text-xs text-muted-foreground">JPG, PNG, or GIF · max 5MB</p>
                        <p className="mt-2 font-body text-xs leading-relaxed text-muted-foreground">
                          Appears on your profile and when you message recruiters.
                        </p>
                      </div>
                    </label>
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="student-bio">Short bio (optional)</Label>
                    <Textarea
                      id="student-bio"
                      className={textareaFieldClass}
                      placeholder="Brief background and what you are looking for next."
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={4}
                      maxLength={300}
                    />
                    <div className="mt-1.5 flex items-start justify-between">
                      <StudentHelp>Two or three sentences. You can change it later in your profile.</StudentHelp>
                      <span className="ml-2 shrink-0 font-data text-[10px] text-muted-foreground">{bio.length}/300</span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelClass} htmlFor="student-cover">Cover photo (optional)</Label>
                    <label
                      htmlFor="student-cover"
                      className="relative block aspect-[3/1] cursor-pointer overflow-hidden rounded-xl border border-dashed border-border bg-muted/30 transition-colors hover:border-primary/40"
                    >
                      {coverPreview ? (
                        <img src={coverPreview} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center font-body text-xs text-muted-foreground">
                          Add a cover photo
                        </span>
                      )}
                      <input
                        id="student-cover"
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) {
                            setCoverFile(file)
                            setCoverPreview(URL.createObjectURL(file))
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* ── STUDENT STEP 1: Education ── */}
              {role === "student" && step === 1 && (
                <div className="space-y-4">
                  <div>
                    <Label className={labelClass} htmlFor="student-university">
                      School or programme <RequiredMark />
                    </Label>
                    {campusLocked ? (
                      <>
                        <p className="mt-1.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
                          {IOBM_UNIVERSITY_NAME}
                        </p>
                        <StudentHelp>Your school is set from IoBM campus sign-in.</StudentHelp>
                      </>
                    ) : (
                      <>
                        <UniversityPicker
                          id="student-university"
                          ariaRequired
                          ariaInvalid={showFieldError("university") && Boolean(universityError)}
                          ariaDescribedBy={showFieldError("university") && universityError ? "student-university-error" : undefined}
                          value={university}
                          onChange={setUniversity}
                          onBlur={() => markFieldTouched("university")}
                        />
                        {showFieldError("university") && universityError ? (
                          <p id="student-university-error" role="alert" className="mt-1 text-xs text-destructive">{universityError}</p>
                        ) : null}
                        <StudentHelp>All HEC-recognized universities in Pakistan. Type to search, or pick Other to enter your own.</StudentHelp>
                      </>
                    )}
                  </div>
                  {campusLocked ? (
                    <>
                      <div>
                        <Label className={labelClass} htmlFor="campus-student-id">
                          Student ID <RequiredMark />
                        </Label>
                        <Input
                          id="campus-student-id"
                          className={inputFieldClass}
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder={IOBM_STUDENT_ID_PLACEHOLDER}
                          value={campusStudentId}
                          aria-required="true"
                          aria-invalid={showFieldError("studentId") && Boolean(studentIdError)}
                          aria-describedby={showFieldError("studentId") && studentIdError ? "student-id-error campus-student-id-help" : "campus-student-id-help"}
                          onBlur={() => markFieldTouched("studentId")}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, "").slice(0, 10)
                            setCampusStudentId(
                              digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
                            )
                          }}
                        />
                        {showFieldError("studentId") && studentIdError ? (
                          <p id="student-id-error" role="alert" className="mt-1 text-xs text-destructive">{studentIdError}</p>
                        ) : null}
                        <StudentHelp id="campus-student-id-help">{IOBM_STUDENT_ID_HELP}</StudentHelp>
                      </div>
                      <div>
                        <Label className={labelClass} htmlFor="iobm-college">
                          College <RequiredMark />
                        </Label>
                        <Select
                          value={iobmCollegeId || undefined}
                          onValueChange={(v) => {
                            const next = v as IobmCollegeId
                            setIobmCollegeId(next)
                            markFieldTouched("college")
                            const programs = iobmProgramsForCollege(next)
                            if (!programs.includes(degree)) setDegree("")
                          }}
                        >
                          <SelectTrigger
                            id="iobm-college"
                            aria-required="true"
                            aria-invalid={showFieldError("college") && Boolean(collegeError)}
                            aria-describedby={showFieldError("college") && collegeError ? "college-error" : undefined}
                            onBlur={() => markFieldTouched("college")}
                            className={cn(inputFieldClass, "w-full justify-between pr-3")}
                          >
                            <SelectValue placeholder="Select college…" />
                          </SelectTrigger>
                          <SelectContent>
                            {IOBM_COLLEGES.map((college) => (
                              <SelectItem key={college.id} value={college.id}>
                                {college.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {showFieldError("college") && collegeError ? (
                          <p id="college-error" role="alert" className="mt-1 text-xs text-destructive">{collegeError}</p>
                        ) : null}
                        <StudentHelp>Choose your IoBM college first — programmes update to match.</StudentHelp>
                      </div>
                      <div>
                        <Label className={labelClass} htmlFor="iobm-program">
                          Program <RequiredMark />
                        </Label>
                        <Select
                          value={degree || undefined}
                          onValueChange={(value) => {
                            setDegree(value)
                            markFieldTouched("program")
                          }}
                          disabled={!iobmCollegeId}
                        >
                          <SelectTrigger
                            id="iobm-program"
                            aria-required="true"
                            aria-invalid={showFieldError("program") && Boolean(programError)}
                            aria-describedby={showFieldError("program") && programError ? "program-error" : undefined}
                            onBlur={() => markFieldTouched("program")}
                            className={cn(inputFieldClass, "w-full justify-between pr-3")}
                          >
                            <SelectValue placeholder={iobmCollegeId ? "Select program…" : "Select a college first…"} />
                          </SelectTrigger>
                          <SelectContent>
                            {iobmProgramsForCollege(iobmCollegeId).map((program) => (
                              <SelectItem key={program} value={program}>
                                {program}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {showFieldError("program") && programError ? (
                          <p id="program-error" role="alert" className="mt-1 text-xs text-destructive">{programError}</p>
                        ) : null}
                        <StudentHelp>Shown for your selected college only.</StudentHelp>
                      </div>
                    </>
                  ) : (
                    <div>
                      <Label className={labelClass} htmlFor="student-degree">
                        Degree and field of study <RequiredMark />
                      </Label>
                      <Input
                        id="student-degree"
                        className={inputFieldClass}
                        placeholder="e.g. B.Sc. Computer Science"
                        value={degree}
                        aria-required="true"
                        aria-invalid={showFieldError("degree") && Boolean(degreeError)}
                        aria-describedby={showFieldError("degree") && degreeError ? "degree-error" : undefined}
                        onBlur={() => markFieldTouched("degree")}
                        onChange={(e) => setDegree(e.target.value)}
                      />
                      {showFieldError("degree") && degreeError ? (
                        <p id="degree-error" role="alert" className="mt-1 text-xs text-destructive">{degreeError}</p>
                      ) : null}
                      <StudentHelp>Include both the level (B.Sc. / M.Sc. / PhD) and the field</StudentHelp>
                    </div>
                  )}
                  <div>
                    <Label className={labelClass} htmlFor="student-graduation-year">
                      Finish year <RequiredMark />
                    </Label>
                    <Select
                      value={graduationYear || undefined}
                      onValueChange={(value) => {
                        setGraduationYear(value)
                        markFieldTouched("graduationYear")
                      }}
                    >
                      <SelectTrigger
                        id="student-graduation-year"
                        aria-required="true"
                        aria-invalid={showFieldError("graduationYear") && Boolean(graduationYearError)}
                        aria-describedby={showFieldError("graduationYear") && graduationYearError ? "graduation-year-error" : undefined}
                        onBlur={() => markFieldTouched("graduationYear")}
                        className={cn(inputFieldClass, "w-full justify-between pr-3")}
                      >
                        <SelectValue placeholder="Select year…" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 16 }, (_, i) => 2015 + i).map((y) => (
                          <SelectItem key={y} value={String(y)}>
                            {y}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {showFieldError("graduationYear") && graduationYearError ? (
                      <p id="graduation-year-error" role="alert" className="mt-1 text-xs text-destructive">{graduationYearError}</p>
                    ) : null}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="student-cgpa">CGPA (optional)</Label>
                    <Input
                      className={inputFieldClass}
                      id="student-cgpa"
                      inputMode="decimal"
                      placeholder="e.g. 3.40"
                      value={cgpa}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^\d.]/g, "")
                        if (v === "" || (Number(v) >= 0 && Number(v) <= 4)) setCgpa(v)
                      }}
                    />
                    <StudentHelp>Out of 4.00. Some employers set a minimum CGPA; without one you won’t see those roles.</StudentHelp>
                  </div>
                  {campusLocked ? null : (
                    <div>
                      <Label className={labelClass}>This is a</Label>
                      <Select value={institutionType} onValueChange={(v) => setInstitutionType(v as "university" | "college")}>
                        <SelectTrigger className={cn(inputFieldClass, "w-full justify-between pr-3")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="university">University</SelectItem>
                          <SelectItem value="college">College</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <label className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-4 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-[var(--primary)]"
                      checked={stillEnrolled}
                      onChange={(e) => setStillEnrolled(e.target.checked)}
                    />
                    <span>I am still in {campusLocked || institutionType === "university" ? "university" : "college"}</span>
                  </label>
                  {stillEnrolled ? (
                    <div>
                      <Label className={labelClass}>Current semester</Label>
                      <Select value={currentSemester || undefined} onValueChange={setCurrentSemester}>
                        <SelectTrigger className={cn(inputFieldClass, "w-full justify-between pr-3")}>
                          <SelectValue placeholder="Select semester…" />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              Semester {n}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <StudentHelp>Some internships are only shown to 7th and 8th semester students.</StudentHelp>
                    </div>
                  ) : (
                    <>
                      <label className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-4 text-sm">
                        <input
                          type="checkbox"
                          className="mt-1 size-4 accent-[var(--primary)]"
                          checked={isAlumni}
                          onChange={(e) => setIsAlumni(e.target.checked)}
                        />
                        <span>
                          <span className="font-medium">I’ve graduated (alumni)</span>
                          <span className="block text-[0.8125rem] text-muted-foreground">
                            Unlocks alumni-only mid-career roles. Keep your employment history current under Profile → Experience.
                          </span>
                        </span>
                      </label>
                      {isAlumni ? (
                        <label className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-4 text-sm">
                          <input
                            type="checkbox"
                            className="mt-1 size-4 accent-[var(--primary)]"
                            checked={mentorshipOptIn}
                            onChange={(e) => setMentorshipOptIn(e.target.checked)}
                          />
                          <span>
                            <span className="font-medium">Open to mentoring current students</span>
                            <span className="block text-[0.8125rem] text-muted-foreground">
                              The Career Development Center may introduce you to students in your field.
                            </span>
                          </span>
                        </label>
                      ) : null}
                    </>
                  )}
                </div>
              )}

              {/* ── STUDENT STEP 2: Experience ── */}
              {role === "student" && step === 2 && (
                <div className="space-y-4">
                  <ExperienceList
                    entries={career.work}
                    onChange={(work) => {
                      setCareer((prev) => ({ ...prev, work }))
                      setCareerDirty(true)
                      setStepError(null)
                    }}
                    emptyHint="Add a job, internship, project, or fellowship — or skip this and add it later from your profile."
                  />
                  <StudentHelp>
                    Optional, but it makes your profile stand out. Everything here can be added or edited any time from
                    Profile → Experience.
                  </StudentHelp>
                </div>
              )}

              {/* ── STUDENT STEP 3: Skills ── */}
              {role === "student" && step === 3 && (
                <div className="space-y-5">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <Label className={cn(labelClass, "mb-0")} htmlFor="student-skills">
                        Skills <RequiredMark />
                      </Label>
                      <span className="font-data text-[10px] text-muted-foreground">{skills.length}/20</span>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        id="student-skills"
                        className={inputFieldClass}
                        placeholder="Type a skill and press Enter"
                        value={skillInput}
                        aria-required="true"
                        aria-invalid={showFieldError("skills") && Boolean(skillsError)}
                        aria-describedby={showFieldError("skills") && skillsError ? "student-skills-error" : undefined}
                        onBlur={() => markFieldTouched("skills")}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            addSkill(skillInput)
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        className="h-11 w-11 shrink-0 rounded-xl"
                        onClick={() => addSkill(skillInput)}
                        disabled={!skillInput.trim()}
                        aria-label="Add skill"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                    {showFieldError("skills") && skillsError ? (
                      <p id="student-skills-error" role="alert" className="mt-1 text-xs text-destructive">{skillsError}</p>
                    ) : null}
                    {/* Picked skills stay in place, filled in; tapping one again removes it. */}
                    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Skills to pick from">
                      {[...skills, ...SKILL_SUGGESTIONS.filter((s) => !skills.includes(s)).slice(0, 8)].map((s) => {
                        const on = skills.includes(s)
                        return (
                          <Button
                            key={s}
                            type="button"
                            variant={on ? "default" : "outline"}
                            aria-pressed={on}
                            className="h-auto min-h-11 max-w-full whitespace-normal px-3.5 py-1.5 sm:min-h-10"
                            onClick={() => {
                              if (on) setSkills(skills.filter((sk) => sk !== s))
                              else addSkill(s)
                            }}
                          >
                            {s}
                            {on ? <X aria-hidden /> : null}
                          </Button>
                        )
                      })}
                    </div>
                    <StudentHelp>Up to 20. You can change them later in your profile.</StudentHelp>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <Label className={cn(labelClass, "mb-0")} htmlFor="student-tools">
                        Tools you&apos;ve used
                      </Label>
                      <span className="font-data text-[10px] text-muted-foreground">{tools.length}/{MAX_TOOLS}</span>
                    </div>
                    <TagInput
                      id="student-tools"
                      values={tools}
                      onChange={setTools}
                      suggestions={TOOL_SUGGESTIONS}
                      max={MAX_TOOLS}
                      placeholder="e.g. Jira, Monday.com, HubSpot, Salesforce, Power BI"
                      addLabel="Add tool"
                    />
                    <StudentHelp>Optional. Employers can ask for specific tools, and matching ones count toward your match.</StudentHelp>
                  </div>

                  <div>
                    <p id="student-categories-label" className={labelClass}>
                      Jobs you want <RequiredMark />
                    </p>
                    <div
                      className="mt-1.5 flex flex-wrap gap-2"
                      role="group"
                      aria-labelledby="student-categories-label"
                      aria-required="true"
                      aria-invalid={showFieldError("categories") && Boolean(categoriesError)}
                      aria-describedby={showFieldError("categories") && categoriesError ? "student-categories-error" : undefined}
                    >
                      {JOB_CATEGORIES.map((c) => (
                        <Button
                          key={c}
                          type="button"
                          variant={preferredCategories.includes(c) ? "default" : "outline"}
                          aria-pressed={preferredCategories.includes(c)}
                          className="min-h-11 px-3.5 sm:min-h-10"
                          onClick={() => {
                            markFieldTouched("categories")
                            setPreferredCategories((prev) =>
                              prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
                            )
                          }}
                        >
                          {c}
                        </Button>
                      ))}
                    </div>
                    {showFieldError("categories") && categoriesError ? (
                      <p id="student-categories-error" role="alert" className="mt-1 text-xs text-destructive">{categoriesError}</p>
                    ) : null}
                    <StudentHelp>You can change these later under Profile → Edit details.</StudentHelp>
                  </div>
                </div>
              )}

              {/* ── STUDENT STEP 4: Links & Resume ── */}
              {role === "student" && step === 4 && (
                <div className="space-y-4">
                  {[
                    { label: "LinkedIn URL", value: linkedinUrl, setter: setLinkedinUrl, placeholder: "https://linkedin.com/in/your-name", required: true, field: "linkedin", error: linkedinError },
                    { label: "GitHub URL", value: githubUrl, setter: setGithubUrl, placeholder: "https://github.com/your-username", required: false, field: "github", error: githubError },
                    { label: "Portfolio / Website", value: portfolioUrl, setter: setPortfolioUrl, placeholder: "https://yourportfolio.com", required: false, field: "portfolio", error: portfolioError },
                  ].map(({ label: fieldLabel, value, setter, placeholder, required, field, error }) => {
                    const inputId = `student-${fieldLabel.toLowerCase().replace(/[^a-z]+/g, "-")}`
                    const showError = showFieldError(field) && Boolean(error)
                    return (
                      <div key={fieldLabel}>
                        <Label className={labelClass} htmlFor={inputId}>
                          {fieldLabel}
                          {required ? <RequiredMark /> : null}
                        </Label>
                        <div className="relative mt-1.5">
                          <Input
                            id={inputId}
                            className={cn(inputFieldClass, "pl-10")}
                            placeholder={placeholder}
                            value={value}
                            aria-required={required ? "true" : undefined}
                            aria-invalid={showError}
                            aria-describedby={showError ? `${inputId}-error` : undefined}
                            onBlur={() => markFieldTouched(field)}
                            onChange={(e) => setter(e.target.value)}
                          />
                          <ExternalLink className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        </div>
                        {showError && error ? (
                          <p id={`${inputId}-error`} role="alert" className="mt-1 text-xs text-destructive">{error}</p>
                        ) : null}
                      </div>
                    )
                  })}
                  <div>
                    <Label className={labelClass}>CV (PDF, up to 10 MB) <RequiredMark /></Label>
                    <label
                      className={cn(
                        "mt-1.5 flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-4 transition-all",
                        resumeFile ? "border-border bg-muted/40" : "border-border hover:bg-sj-lav-2"
                      )}
                    >
                      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", resumeFile ? "bg-muted" : "bg-muted/50")}>
                        <FileText className={cn("h-5 w-5", resumeFile ? "text-foreground" : "text-muted-foreground")} />
                      </div>
                      {resumeFile
                        ? <div><p className="font-body text-sm font-medium text-foreground">{resumeFile.name}</p><p className="font-body text-xs text-muted-foreground">Click to replace</p></div>
                        : existingResumeUrl
                          ? <div><p className="font-body text-sm font-medium text-foreground">CV on file</p><p className="font-body text-xs text-muted-foreground">Click to replace</p></div>
                          : <div><p className="font-body text-sm text-muted-foreground">Upload CV (PDF)</p><p className="font-body text-xs text-muted-foreground">Required · Max 10MB</p></div>}
                      <input type="file" accept=".pdf" className="hidden" aria-required="true" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} />
                    </label>
                    {attemptedStep === step && resumeError ? (
                      <p role="alert" className="mt-1 text-xs text-destructive">{resumeError}</p>
                    ) : null}
                    <StudentHelp>
                      Recruiters can download your CV when you apply. After setup, you can also build one in Resume and add
                      internships, projects, and certifications under Profile → Experience.
                    </StudentHelp>
                  </div>
                  <div>
                    <Label className={labelClass}>Profile video (optional)</Label>
                    <label
                      className={cn(
                        "mt-1.5 flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-4 transition-all",
                        profileVideoFile ? "border-border bg-muted/40" : "border-border hover:bg-sj-lav-2"
                      )}
                    >
                      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", profileVideoFile ? "bg-muted" : "bg-muted/50")}>
                        <Video className={cn("h-5 w-5", profileVideoFile ? "text-foreground" : "text-muted-foreground")} />
                      </div>
                      {profileVideoFile
                        ? <div><p className="font-body text-sm font-medium text-foreground">{profileVideoFile.name}</p><p className="font-body text-xs text-muted-foreground">Click to replace</p></div>
                        : <div><p className="font-body text-sm text-muted-foreground">Intro video (optional)</p><p className="font-body text-xs text-muted-foreground">MP4 or WebM · max 50MB · you can also record from Profile</p></div>}
                      <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => setProfileVideoFile(e.target.files?.[0] || null)} />
                    </label>
                  </div>
                </div>
              )}

              {/* ── RECRUITER STEP 0: Company ── */}
              {role === "recruiter" && step === 0 && (
                <div className="space-y-4">
                  <div>
                    <Label className={labelClass}>
                      Company Name <span className="text-muted-foreground">*</span>
                    </Label>
                    <CompanyPicker
                      value={companyName}
                      onChange={(next) => {
                        setCompanyName(next)
                        setStepError(null)
                      }}
                    />
                    <HelpText>Search Pakistani employers, or pick Other to type your own. Shown on all your job postings.</HelpText>
                  </div>
                  <div>
                    <Label className={labelClass}>Company Description</Label>
                    <Textarea
                      className={textareaFieldClass}
                      placeholder="What you do, who you hire, and what candidates should know."
                      value={companyDescription}
                      onChange={(e) => setCompanyDescription(e.target.value)}
                      rows={4}
                      maxLength={500}
                    />
                    <div className="mt-1.5 flex items-start justify-between">
                      <HelpText>Shown on your company card before candidates swipe.</HelpText>
                      <span className="ml-2 shrink-0 font-data text-[10px] text-muted-foreground">{companyDescription.length}/500</span>
                    </div>
                  </div>
                  <div>
                    <Label className={labelClass}>Website URL</Label>
                    <div className="relative mt-1.5">
                      <Input
                        className={cn(inputFieldClass, "pl-10")}
                        placeholder="https://yourcompany.com"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                      />
                      <ExternalLink className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </div>
                  <div>
                    <Label className={labelClass}>Calendly link</Label>
                    <Input
                      className={inputFieldClass}
                      placeholder="https://calendly.com/your-company/30min"
                      value={calendlyUrl}
                      onChange={(e) => setCalendlyUrl(e.target.value)}
                    />
                    <HelpText>Sent to candidates when you shortlist them, so they can book a 30-minute interview.</HelpText>
                  </div>
                  <div>
                    <Label className={labelClass}>Industry</Label>
                    <Select value={industry || undefined} onValueChange={setIndustry}>
                      <SelectTrigger className={cn(inputFieldClass, "w-full justify-between pr-3")}>
                        <SelectValue placeholder="What space are you in?" />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPANY_INDUSTRIES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className={labelClass}>Employees</Label>
                    <Select value={employeeCount || undefined} onValueChange={setEmployeeCount}>
                      <SelectTrigger className={cn(inputFieldClass, "w-full justify-between pr-3")}>
                        <SelectValue placeholder="Team size" />
                      </SelectTrigger>
                      <SelectContent>
                        {EMPLOYEE_RANGES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {/* ── RECRUITER STEP 1: Hiring Focus ── */}
              {role === "recruiter" && step === 1 && (
                <div className="space-y-4">
                  <div>
                    <Label className={labelClass}>Your Bio</Label>
                    <Textarea
                      className={textareaFieldClass}
                      placeholder="Tell candidates about yourself and your role at the company…"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={3}
                      maxLength={300}
                    />
                  </div>
                  <div>
                    <Label className={labelClass}>Hiring Focus</Label>
                    <Input
                      className={inputFieldClass}
                      placeholder="e.g. Software engineering interns, Full-stack developers"
                      value={hiringFocus}
                      onChange={(e) => setHiringFocus(e.target.value)}
                    />
                    <HelpText>Helps candidates judge fit before they apply.</HelpText>
                  </div>
                  <div>
                    <Label className={labelClass}>Profile video (optional)</Label>
                    <label
                      className={cn(
                        "mt-1.5 flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-4 transition-all",
                        profileVideoFile ? "border-border bg-muted/40" : "border-border hover:bg-sj-lav-2"
                      )}
                    >
                      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", profileVideoFile ? "bg-muted" : "bg-muted/50")}>
                        <Video className={cn("h-5 w-5", profileVideoFile ? "text-foreground" : "text-muted-foreground")} />
                      </div>
                      {profileVideoFile
                        ? <div><p className="font-body text-sm font-medium text-foreground">{profileVideoFile.name}</p><p className="font-body text-xs text-muted-foreground">Click to replace</p></div>
                        : <div><p className="font-body text-sm text-muted-foreground">Intro video (optional)</p><p className="font-body text-xs text-muted-foreground">MP4 or WebM · max 50MB</p></div>}
                      <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => setProfileVideoFile(e.target.files?.[0] || null)} />
                    </label>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-4">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div>
                      <p className="mb-1 text-xsr text-foreground">Admin review</p>
                      <p className="font-body text-xs leading-relaxed text-muted-foreground">
                        New recruiter accounts are reviewed before listings go live. You can still use the product while pending; we will email you when approved.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              </CardContent>

              <CardFooter className={cn("flex flex-col items-stretch p-0", isStudent ? "pt-6" : "border-t border-border bg-muted/30")}>
                <div className={isStudent ? "w-full" : "w-full px-5 py-4 sm:px-6"}>
                  {stepError && (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/10 p-3.5"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                      <p className="font-body text-sm text-destructive">{stepError}</p>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      {step > 0 && (
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-11 px-5"
                          onClick={() => {
                            setStep(step - 1)
                            setStepError(null)
                          }}
                        >
                          Back
                        </Button>
                      )}
                      {step < totalSteps - 1 && !currentStep.required && (
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-11 px-3 text-sj-muted"
                          onClick={() => {
                            setStep(step + 1)
                            setStepError(null)
                          }}
                        >
                          Skip this step
                        </Button>
                      )}
                    </div>
                    <div className="flex w-full min-w-0 sm:w-auto sm:justify-end">
                      {step < totalSteps - 1 ? (
                        <Button
                          type="button"
                          className="h-11 w-full px-8 sm:w-auto"
                          onClick={() => {
                            if (canProceed()) setStep(step + 1)
                          }}
                        >
                          Continue
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant={isStudent ? "gradient" : "default"}
                          className="h-11 w-full px-8 sm:w-auto"
                          onClick={handleComplete}
                          loading={loading || uploading}
                          loadingText={uploading ? "Uploading…" : "Saving…"}
                        >
                          {isStudent ? null : <CheckCircle2 className="h-4 w-4" />}
                          {isStudent ? "Finish and see jobs" : "Finish"}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardFooter>
            </Card>
          </div>
        </div>

        {isStudent ? (
          <StudentPreview
            name={displayName}
            photo={avatarPreview}
            bio={bio}
            degree={degree}
            school={university}
            year={graduationYear}
            skills={skills}
          />
        ) : (
          <OnboardingGuidancePanel step={step} totalSteps={totalSteps} />
        )}
      </div>
    </div>
  )
}
