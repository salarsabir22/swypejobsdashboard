import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { HelpCenter, type HelpTopic } from "@/components/help/HelpCenter"
import { getRequestUser } from "@/lib/nav/app-shell-user"

const STUDENT: HelpTopic[] = [
  { href: "/discover", title: "How swiping works", body: "Apply, pass, save and undo" },
  { href: "/profile", title: "Who can see my profile?", body: "What employers and your school see" },
  { href: "/matches", title: "Why was my application closed?", body: "What closed and passed mean" },
  { href: "/internships", title: "Get internship credit", body: "Log hours and upload letters" },
  { href: "/resume", title: "Build my CV", body: "Make a CV from your profile in minutes" },
  { href: "/career-office", title: "Change my school", body: "Move to another career center" },
]

const EMPLOYER: HelpTopic[] = [
  { href: "/jobs/new", title: "Post your first job", body: "Free, and live in about five minutes" },
  { href: "/discover", title: "Shortlist applicants", body: "Swipe, compare and move people forward" },
  { href: "/matches", title: "Use the pipeline", body: "Stages, notes and decisions" },
  { href: "/partnerships", title: "Partner with a campus", body: "How career centers approve your jobs" },
  { href: "/chat", title: "Message candidates", body: "Chats open when you shortlist someone" },
  { href: "/company", title: "Edit your company page", body: "What job seekers see on every listing" },
]

const CAMPUS: HelpTopic[] = [
  { href: "/campus/approvals", title: "Approve or hold a job", body: "What employers see when you decide" },
  { href: "/campus/people", title: "Find a student", body: "Profiles, applications and notes" },
  { href: "/campus/events", title: "Run a career fair", body: "Create an event and track sign-ups" },
  { href: "/campus/reports", title: "Export a report", body: "CSV, Excel or PDF for any period" },
  { href: "/campus/users", title: "Add a teammate", body: "Invite staff and choose what they can open" },
  { href: "/campus/settings", title: "Set up campus sign-in", body: "Single sign-on for students and staff" },
]

export default async function HelpPage() {
  const { supabase, user } = await getRequestUser()
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
    : { data: null }
  const role = (profile?.role as string | null) ?? null
  const topics = role === "recruiter" ? EMPLOYER : role === "university" || role === "admin" ? CAMPUS : STUDENT
  const description =
    role === "recruiter"
      ? "Guides for hiring on SwypeJobs. A real person replies within one working day."
      : role === "university" || role === "admin"
        ? "Guides for running your career center. A real person replies within one working day."
        : "Answers in plain words. A real person replies within a day."

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <DashboardPageHeader title="Help and feedback" description={description} />
      <HelpCenter topics={topics} role={role} hours="Mon–Sat, 10 am – 6 pm" />
    </div>
  )
}
