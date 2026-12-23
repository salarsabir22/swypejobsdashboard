import Link from "next/link"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { HelpCenter, type HelpTopic } from "@/components/help/HelpCenter"
import { getRequestUser } from "@/lib/nav/app-shell-user"

// Each topic answers the question here; the link opens the page to do it.
const ACCOUNT: HelpTopic[] = [
  {
    href: "/forgot-password",
    title: "Reset or change my password",
    body: "Forgot it, or want a new one",
    answer:
      "Signed out: on the sign-in page choose Forgot password and we email you a reset link. Signed in with Google or campus sign-in: your password is managed there.",
    keywords: "password reset forgot login sign in account email",
  },
]

const STUDENT: HelpTopic[] = [
  { href: "/discover", title: "How swiping works", body: "Apply, pass, save and undo", answer: "Swipe right or press Apply to apply, left to pass, and Save to keep a role for later. Undo brings back the last card, including an application you sent by mistake.", keywords: "apply pass save undo swipe application withdraw" },
  { href: "/profile", title: "Who can see my profile?", body: "What employers and your school see", answer: "Employers see your profile when you apply to their jobs. Your career office sees it too. Turn on Let employers find me if you also want verified employers to find you in search. People outside SwypeJobs can only open your profile link if you turn on Anyone can see my profile in Settings (your CV, CGPA and contact details stay hidden from them).", keywords: "privacy visible hidden discoverable public anyone profile employers" },
  { href: "/matches", title: "Why was my application closed?", body: "What closed and passed mean", answer: "Closed means the job stopped taking applications. Passed means the employer chose other candidates for this role. You can still apply to their other jobs.", keywords: "closed passed rejected status application" },
  { href: "/internships", title: "Get internship credit", body: "Log hours and upload letters", answer: "Add your internship under Internship credit with the company, dates and hours, then upload your offer or completion letter. Your career office reviews it.", keywords: "internship credit hours letter" },
  { href: "/resume", title: "Build my CV", body: "Make a CV from your profile in minutes", answer: "The CV builder fills in from your profile. Edit any section, pick a layout, and download it as PDF or Word.", keywords: "cv resume download pdf word cover letter" },
  { href: "/discover", title: "Report a fake job", body: "Tell us and we will look into it", answer: "Use the form below and choose A job looks fake. Add the job title and company so we can find it. Never pay anyone to apply.", keywords: "report fake scam job fraud fee money" },
  { href: "/career-office", title: "Change my school", body: "Move to another career center", answer: "Your career center comes from the university on your profile. Change your university under Profile and the new career office connects your account.", keywords: "school university campus career center change" },
  ...ACCOUNT,
]

const EMPLOYER: HelpTopic[] = [
  { href: "/jobs/new", title: "Post your first job", body: "Free, and live in about five minutes", answer: "Choose Post a job, fill in the role, pay and location, then send it. Partner campuses review it before their students see it.", keywords: "post job create listing publish" },
  { href: "/jobs", title: "Why is my job pending or held?", body: "How career centers review jobs", answer: "Partner campuses review a job before their students see it. If one holds or declines it, the reason is shown to you so you can fix the listing.", keywords: "pending held hold declined review approval job status why" },
  { href: "/discover", title: "Shortlist applicants", body: "Swipe, compare and move people forward", answer: "Open Applicants and pick a job. Shortlist opens a chat with the person; Pass hides them from that role.", keywords: "shortlist applicants candidates swipe pass" },
  { href: "/matches", title: "Use the pipeline", body: "Stages, notes and decisions", answer: "Pipeline shows everyone you're talking to, by stage. Move people between Shortlisted, Interview, Offer and Hired, or archive them.", keywords: "pipeline stage interview offer hired archive" },
  { href: "/partnerships", title: "Partner with a campus", body: "How career centers approve your jobs", answer: "Request a partnership with a university. Once its career office approves, your jobs go to its review queue and then to students.", keywords: "partner campus university approval" },
  { href: "/chat", title: "Message candidates", body: "Chats open when you shortlist someone", answer: "Shortlisting someone opens a chat. You can propose an interview time from the chat menu; the candidate accepts or declines there.", keywords: "message chat interview candidate" },
  { href: "/company", title: "Edit your company page", body: "What job seekers see on every listing", answer: "The company owner edits the profile and adds or removes recruiters under Company.", keywords: "company profile recruiter team" },
  ...ACCOUNT,
]

const CAMPUS: HelpTopic[] = [
  { href: "/campus/approvals", title: "Approve or hold a job", body: "What employers see when you decide", answer: "Approve to show the job to your students. Hold or Decline asks for a reason, which the employer sees so they can fix the listing.", keywords: "approve hold decline review job" },
  { href: "/campus/people", title: "Find a student", body: "Profiles, applications and notes", answer: "Search People by name, student ID or programme, then open a profile to see the CV and applications.", keywords: "student search people directory" },
  { href: "/campus/events", title: "Run a career fair", body: "Create an event and track sign-ups", answer: "Create the event under Events, choose who can see it and whether registration is required. Edit or cancel it there; registered students are told.", keywords: "event career fair rsvp registration cancel edit" },
  { href: "/campus/reports", title: "Export a report", body: "CSV, Excel or PDF for any period", answer: "Open Reports, pick the period, and use Export to download CSV, Excel or PDF.", keywords: "report export csv excel pdf" },
  { href: "/campus/users", title: "Add a teammate", body: "Invite staff and choose what they can open", answer: "Under Team and access, invite a colleague by email and choose their role and what they can open.", keywords: "staff teammate invite access role" },
  { href: "/campus/settings", title: "Set up campus sign-in", body: "Single sign-on for students and staff", answer: "Campus sign-in is set up with SwypeJobs support. Contact us below with your IT contact.", keywords: "sso sign in login campus" },
  { href: "/account", title: "Change my name or password", body: "Your own account", answer: "Open My account from the menu at the bottom of the sidebar to change your name or password.", keywords: "password name account profile" },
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
      {role === "student" ? (
        <Link href="/profile" className="-mb-4 inline-flex min-h-11 items-center text-sm text-sj-muted hover:text-sj-ink">
          ← Me
        </Link>
      ) : null}
      <DashboardPageHeader title="Help and feedback" description={description} />
      <HelpCenter topics={topics} role={role} hours="Mon–Sat, 10 am – 6 pm" />
    </div>
  )
}
