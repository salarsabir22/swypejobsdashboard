// Sample IoBM data for demos: students, alumni, and employers (CDC feedback, Dec 2026).
//
//   node --env-file=.env.local scripts/seed-sample-data.mjs                 dry run: prints the plan
//   node --env-file=.env.local scripts/seed-sample-data.mjs --confirm       creates or updates the accounts
//   node --env-file=.env.local scripts/seed-sample-data.mjs --confirm --with-jobs
//                                                                            also 1–2 jobs per employer, as Pending
//   node --env-file=.env.local scripts/seed-sample-data.mjs --remove        dry run of the removal
//   node --env-file=.env.local scripts/seed-sample-data.mjs --remove --confirm
//
// Options: --students=50 --alumni=50 --employers=50 (defaults 50 each).
// Set SEED_PASSWORD in .env.local to be able to sign in as a sample account; otherwise each gets a
// random password nobody knows.
//
// Safety:
// - Every account uses an @seed.swypejobs.test email and carries user_metadata.seed = SEED_TAG.
//   --remove only ever touches accounts with that tag.
// - Employer names are invented, not real companies.
// - Jobs (opt-in) are created with moderation_status "pending": they sit in the CDC Approvals queue
//   and no real student sees them until the CDC approves one.
// - Re-running is safe: accounts are matched by email and updated, not duplicated.
import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"

const SEED_TAG = "sample-dec-2026"
const DOMAIN = "seed.swypejobs.test"
const UNIVERSITY = "Institute of Business Management (IoBM), Karachi"

const args = process.argv.slice(2)
const confirm = args.includes("--confirm")
const remove = args.includes("--remove")
const withJobs = args.includes("--with-jobs")
const count = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`))
  const n = hit ? Number(hit.split("=")[1]) : fallback
  if (!Number.isInteger(n) || n < 0 || n > 500) throw new Error(`--${name} must be a whole number from 0 to 500`)
  return n
}
const N_STUDENTS = count("students", 50)
const N_ALUMNI = count("alumni", 50)
const N_EMPLOYERS = count("employers", 50)

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (run with --env-file=.env.local).")
  process.exit(1)
}
const s = createClient(url, key, { auth: { persistSession: false } })

// ---------------------------------------------------------------------------------------------
// Deterministic data: the same index always gives the same person, so re-runs update in place.

function rng(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (r, list) => list[Math.floor(r() * list.length)]
const pickN = (r, list, n) => {
  const pool = [...list]
  const out = []
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0])
  return out
}
const pad = (n) => String(n).padStart(2, "0")

const FIRST_F = ["Ayesha", "Fatima", "Hira", "Zainab", "Maryam", "Sana", "Iqra", "Mahnoor", "Aiman", "Hafsa", "Noor", "Rabia", "Amna", "Laiba", "Mehwish", "Sadia", "Anum", "Kinza", "Areeba", "Saba"]
const FIRST_M = ["Ali", "Ahmed", "Hamza", "Usman", "Bilal", "Hassan", "Zain", "Saad", "Fahad", "Omer", "Daniyal", "Taha", "Muneeb", "Shahzaib", "Rayyan", "Abdullah", "Haris", "Talha", "Faizan", "Arsalan"]
const LAST = ["Khan", "Ahmed", "Siddiqui", "Malik", "Qureshi", "Sheikh", "Hussain", "Raza", "Baig", "Abbasi", "Chaudhry", "Mirza", "Javed", "Iqbal", "Farooq", "Hashmi", "Rizvi", "Ansari", "Memon", "Shah"]
const PROGRAMMES = [
  { degree: "BBA", department: "Business Administration", college: "College of Business Management", cats: ["Marketing", "Finance", "Operations", "HR"] },
  { degree: "BS Accounting and Finance", department: "Accounting and Finance", college: "College of Business Management", cats: ["Finance", "Consulting"] },
  { degree: "BS Economics", department: "Economics", college: "College of Economics and Social Development", cats: ["Finance", "Consulting", "Data Science"] },
  { degree: "BS Computer Science", department: "Computer Science", college: "College of Computer Science and Information Systems", cats: ["Software Engineering", "Data Science"] },
  { degree: "BS Software Engineering", department: "Software Engineering", college: "College of Computer Science and Information Systems", cats: ["Software Engineering", "Product Management"] },
  { degree: "BS Media Studies", department: "Media Studies", college: "College of Media and Communication", cats: ["Marketing", "Design"] },
  { degree: "BS Business and Psychology", department: "Psychology", college: "College of Business Management", cats: ["HR", "Consulting", "Marketing"] },
  { degree: "BE Electrical Engineering", department: "Electrical Engineering", college: "College of Engineering Sciences", cats: ["Operations", "Software Engineering"] },
]
const SKILLS = {
  "Software Engineering": ["JavaScript", "TypeScript", "React", "Python", "SQL", "Git", "Node.js"],
  "Data Science": ["Python", "SQL", "Power BI", "Excel", "Statistics", "Tableau"],
  "Product Management": ["Figma", "User Research", "Jira", "SQL", "Communication"],
  Design: ["Figma", "Adobe Illustrator", "Canva", "UI Design", "Branding"],
  Marketing: ["Social Media", "Content Writing", "Canva", "Google Analytics", "SEO", "Communication"],
  Finance: ["Microsoft Excel", "Financial Analysis", "Accounting", "Financial Modelling", "QuickBooks"],
  Operations: ["Microsoft Excel", "Supply Chain", "Process Mapping", "SAP", "Communication"],
  Sales: ["Sales", "Negotiation", "CRM", "Customer Service", "Communication"],
  HR: ["Recruiting", "Communication", "MS Office", "Employee Relations", "Training"],
  Consulting: ["Microsoft Excel", "PowerPoint", "Research", "Financial Analysis", "Communication"],
}
const CITIES = ["Karachi", "Karachi", "Karachi", "Lahore", "Islamabad"]

// Invented employer names (prefix + sector word). Deliberately not real companies.
const CO_PREFIX = ["Indus", "Margalla", "Clifton", "Saffron", "Ravi", "Thar", "Kirthar", "Mehran", "Chenab", "Hunza", "Lyari", "Gwadar", "Karakoram", "Jhelum", "Seaview", "Makran", "Kohsar", "Sindhu", "Nanga", "Shalimar", "Pasni", "Khyber", "Swat", "Deosai", "Ormara"]
const CO_SECTOR = [
  { word: "Ledger", industry: "Financial Services", cats: ["Finance", "Consulting"] },
  { word: "Labs", industry: "Software and IT", cats: ["Software Engineering", "Data Science", "Product Management"] },
  { word: "Retail", industry: "Retail and FMCG", cats: ["Marketing", "Sales", "Operations"] },
  { word: "Logistics", industry: "Logistics", cats: ["Operations", "Data Science"] },
  { word: "Media", industry: "Media and Advertising", cats: ["Marketing", "Design"] },
  { word: "Foods", industry: "Food and Beverage", cats: ["Marketing", "Operations", "Sales"] },
  { word: "Textiles", industry: "Textiles and Manufacturing", cats: ["Operations", "Finance", "HR"] },
  { word: "Analytics", industry: "Consulting", cats: ["Consulting", "Data Science", "Finance"] },
  { word: "Health", industry: "Healthcare", cats: ["Operations", "HR", "Marketing"] },
  { word: "Energy", industry: "Energy", cats: ["Operations", "Finance"] },
]
const ROLE_TITLES = {
  "Software Engineering": ["Software Engineering Intern", "Junior Frontend Developer", "Backend Engineer (Graduate)"],
  "Data Science": ["Data Analyst Intern", "Junior Data Analyst", "Business Intelligence Trainee"],
  "Product Management": ["Associate Product Manager", "Product Intern"],
  Design: ["Graphic Design Intern", "UI/UX Design Intern"],
  Marketing: ["Brand Marketing Intern", "Digital Marketing Associate", "Social Media Intern"],
  Finance: ["Finance Intern", "Junior Financial Analyst", "Audit Trainee"],
  Operations: ["Operations Intern", "Supply Chain Trainee"],
  Sales: ["Sales Associate", "Business Development Intern"],
  HR: ["HR Intern", "Talent Acquisition Associate"],
  Consulting: ["Consulting Analyst Intern", "Research Associate"],
}

function person(kind, i) {
  const r = rng((kind === "student" ? 1000 : 2000) + i)
  const female = r() < 0.5
  const first = pick(r, female ? FIRST_F : FIRST_M)
  const last = pick(r, LAST)
  const prog = pick(r, PROGRAMMES)
  const cats = pickN(r, prog.cats, Math.min(2, prog.cats.length))
  const skills = [...new Set(cats.flatMap((c) => pickN(r, SKILLS[c], 3)))].slice(0, 6)
  const alumni = kind === "alumni"
  const gradYear = alumni ? 2019 + Math.floor(r() * 6) : 2026 + Math.floor(r() * 3)
  const intake = gradYear - 4
  const studentId = `${intake}${pad(1 + Math.floor(r() * 9))}${String(100 + Math.floor(r() * 900))}`
  const semester = alumni ? null : Math.max(1, Math.min(8, 8 - (gradYear - 2026) * 2 - Math.floor(r() * 2)))
  const handle = `${first}-${last}-${kind}-${pad(i)}`.toLowerCase()
  const workHistory = alumni
    ? [
        {
          title: pick(r, ROLE_TITLES[cats[0]]).replace(/ Intern$| Trainee$/, ""),
          company: `${pick(r, CO_PREFIX)} ${pick(r, CO_SECTOR).word}`,
          job_type: "full_time",
          start: `${gradYear}-07`,
          end: null,
          description: "Sample alumni record created for demos.",
        },
      ]
    : r() < 0.4
      ? [
          {
            title: pick(r, ROLE_TITLES[cats[0]]),
            company: `${pick(r, CO_PREFIX)} ${pick(r, CO_SECTOR).word}`,
            job_type: "internship",
            start: `${gradYear - 1}-06`,
            end: `${gradYear - 1}-08`,
            description: "Summer internship (sample data).",
          },
        ]
      : []
  return {
    email: `${kind}-${pad(i)}@${DOMAIN}`,
    fullName: `${first} ${last}`,
    profile: {
      role: "student",
      full_name: `${first} ${last}`,
      bio: alumni
        ? `IoBM ${prog.degree} graduate (${gradYear}). Open to mentoring current students.`
        : `${prog.degree} student at IoBM, looking for ${cats.join(" and ").toLowerCase()} roles.`,
    },
    student: {
      university: UNIVERSITY,
      institution_type: "university",
      degree: prog.degree,
      department: prog.department,
      college: prog.college,
      graduation_year: gradYear,
      still_enrolled: !alumni,
      current_semester: semester,
      campus_student_id: studentId,
      cgpa: Number((2.4 + r() * 1.6).toFixed(2)),
      gender: female ? "female" : "male",
      skills,
      interests: cats,
      preferred_job_categories: cats,
      preferred_locations: ["Karachi"],
      linkedin_url: `https://www.linkedin.com/in/${handle}`,
      phone: `+92 3${Math.floor(r() * 5)}${Math.floor(r() * 10)} ${String(1000000 + Math.floor(r() * 8999999))}`,
      personal_email: `${handle}@${DOMAIN}`,
      is_alumni: alumni,
      mentorship_opt_in: alumni && r() < 0.6,
      work_history: workHistory,
      projects: [],
      certifications: [],
      discoverable: false,
    },
  }
}

function employer(i) {
  const r = rng(3000 + i)
  const sector = CO_SECTOR[i % CO_SECTOR.length]
  const name = `${CO_PREFIX[i % CO_PREFIX.length]} ${sector.word}${i >= CO_PREFIX.length ? " Group" : ""}`
  const recruiterFirst = pick(r, r() < 0.5 ? FIRST_F : FIRST_M)
  const recruiterLast = pick(r, LAST)
  const city = pick(r, CITIES)
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
  const jobs = Array.from({ length: 1 + Math.floor(r() * 2) }, (_, j) => {
    const cat = pick(r, sector.cats)
    const internship = r() < 0.6
    const low = internship ? 25 + Math.floor(r() * 30) : 80 + Math.floor(r() * 70)
    return {
      title: pick(r, ROLE_TITLES[cat]),
      description: `Sample listing for demos (${name}). You will work with the ${cat.toLowerCase()} team on real projects, with a mentor and weekly check-ins.`,
      job_type: internship ? "internship" : "full_time",
      category: cat,
      required_skills: pickN(r, SKILLS[cat], 3),
      nice_to_have_skills: pickN(r, SKILLS[cat], 2),
      location: city,
      is_remote: false,
      salary_min: low * 1000,
      salary_max: (low + 15 + Math.floor(r() * 20)) * 1000,
      salary_currency: "PKR",
      distribution_scope: "partner_universities",
      target_universities: [UNIVERSITY],
      moderation_status: "pending",
      is_active: true,
      screening_questions: [],
      required_semesters: [],
      is_international: false,
      degree_programs: [],
      graduation_years: [],
      experience_level: "any",
      alumni_only: false,
      target_genders: [],
      departments: [],
      location_preferences: [],
      _key: j,
    }
  })
  return {
    email: `employer-${pad(i)}@${DOMAIN}`,
    fullName: `${recruiterFirst} ${recruiterLast}`,
    profile: { role: "recruiter", full_name: `${recruiterFirst} ${recruiterLast}`, bio: `Talent team at ${name} (sample).` },
    company: {
      company_name: name,
      industry: sector.industry,
      description: `${name} is a sample ${sector.industry.toLowerCase()} company created for SwypeJobs demos. Not a real business.`,
      hiring_focus: `Interns and fresh graduates for ${sector.cats.join(", ").toLowerCase()}.`,
      website_url: `https://${slug}.${DOMAIN}`,
      employee_count: pick(r, ["11-50", "51-200", "201-500", "501-1000"]),
      is_approved: true,
    },
    jobs,
  }
}

// ---------------------------------------------------------------------------------------------

// auth.admin.listUsers fails on this project ("Database error finding users"), so accounts are
// looked up one at a time by their known email. generateLink returns the user and sends nothing.
// Use "recovery": a "magiclink" link silently CREATES the account when it doesn't exist.
async function findUser(email) {
  const { data, error } = await s.auth.admin.generateLink({ type: "recovery", email })
  if (error) {
    if (/not.?found|no user|does not exist/i.test(error.message) || error.status === 404) return null
    throw new Error(`${email}: ${error.message}`)
  }
  return data.user
}

async function ensureUser(email, fullName, role) {
  const { data, error } = await s.auth.admin.createUser({
    email,
    password: process.env.SEED_PASSWORD || randomBytes(24).toString("base64url"),
    email_confirm: true,
    user_metadata: {
      seed: SEED_TAG,
      full_name: fullName,
      role,
      // Marks setup as done so sample accounts never get sent to onboarding.
      onboarding_completed_at: new Date().toISOString(),
    },
  })
  if (!error) return data.user.id
  if (!/already|registered|exists/i.test(error.message)) throw new Error(`${email}: ${error.message}`)
  const user = await findUser(email)
  if (!user) throw new Error(`${email}: exists but could not be looked up`)
  if (user.user_metadata?.seed !== SEED_TAG) throw new Error(`${email} exists and is not a sample account; refusing to change it`)
  if (process.env.SEED_PASSWORD) await s.auth.admin.updateUserById(user.id, { password: process.env.SEED_PASSWORD })
  return user.id
}

async function upsert(table, row, onConflict) {
  const { error } = await s.from(table).upsert(row, { onConflict })
  if (error) throw new Error(`${table}: ${error.message}`)
}

async function removeAll() {
  // Same --students/--alumni/--employers counts as when seeding (defaults 50 each).
  const emails = [
    ...Array.from({ length: N_STUDENTS }, (_, i) => `student-${pad(i + 1)}@${DOMAIN}`),
    ...Array.from({ length: N_ALUMNI }, (_, i) => `alumni-${pad(i + 1)}@${DOMAIN}`),
    ...Array.from({ length: N_EMPLOYERS }, (_, i) => `employer-${pad(i + 1)}@${DOMAIN}`),
  ]
  const users = []
  for (const email of emails) {
    const user = await findUser(email)
    if (user?.user_metadata?.seed === SEED_TAG) users.push(user)
  }
  console.log(`${users.length} sample accounts tagged ${SEED_TAG}.`)
  if (!users.length) return
  if (!confirm) {
    console.log("Dry run. Re-run with --remove --confirm to delete them and everything they own.")
    return
  }
  const ids = users.map((u) => u.id)
  const owned = [
    ["job_swipes", "student_id"],
    ["matches", "student_id"],
    ["matches", "recruiter_id"],
    ["jobs", "recruiter_id"],
    ["campus_employer_partners", "recruiter_id"],
    ["campus_event_rsvps", "student_id"],
    ["notifications", "user_id"],
    ["student_profiles", "id"],
    ["recruiter_profiles", "id"],
    ["profiles", "id"],
  ]
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    for (const [table, column] of owned) {
      const { error } = await s.from(table).delete().in(column, chunk)
      if (error && !/does not exist|schema cache/i.test(error.message)) console.log(`  ${table}.${column}: ${error.message}`)
    }
  }
  let failed = 0
  for (const id of ids) {
    const { error } = await s.auth.admin.deleteUser(id)
    if (error) {
      failed++
      console.log(`  auth user ${id}: ${error.message}`)
    }
  }
  console.log(`Removed ${ids.length - failed} sample accounts.`)
}

async function seed() {
  const students = Array.from({ length: N_STUDENTS }, (_, i) => person("student", i + 1))
  const alumni = Array.from({ length: N_ALUMNI }, (_, i) => person("alumni", i + 1))
  const employers = Array.from({ length: N_EMPLOYERS }, (_, i) => employer(i + 1))
  const jobCount = employers.reduce((n, e) => n + e.jobs.length, 0)

  console.log(`Campus: ${UNIVERSITY}`)
  console.log(`Students: ${students.length}  Alumni: ${alumni.length}  Employers: ${employers.length}${withJobs ? `  Jobs (pending CDC review): ${jobCount}` : "  Jobs: none (add --with-jobs)"}`)
  console.log("Examples:")
  for (const p of [students[0], alumni[0]].filter(Boolean)) {
    console.log(`  ${p.email}  ${p.fullName} · ${p.student.degree} · ${p.student.graduation_year} · ID ${p.student.campus_student_id}`)
  }
  if (employers[0]) console.log(`  ${employers[0].email}  ${employers[0].company.company_name} (${employers[0].company.industry})`)
  if (!confirm) {
    console.log("\nDry run: nothing written. Re-run with --confirm to create the accounts.")
    return
  }

  let done = 0
  for (const p of [...students, ...alumni]) {
    const id = await ensureUser(p.email, p.fullName, "student")
    await upsert("profiles", { id, ...p.profile }, "id")
    await upsert("student_profiles", { id, ...p.student }, "id")
    if (++done % 10 === 0) console.log(`  ${done} students and alumni…`)
  }

  let jobsMade = 0
  for (const e of employers) {
    const id = await ensureUser(e.email, e.fullName, "recruiter")
    await upsert("profiles", { id, ...e.profile }, "id")
    await upsert("recruiter_profiles", { id, ...e.company }, "id")
    // Partner of IoBM, so they appear under Partners & Stakeholders → Employers.
    const { data: partner } = await s
      .from("campus_employer_partners")
      .select("id")
      .eq("recruiter_id", id)
      .eq("university", UNIVERSITY)
      .maybeSingle()
    if (!partner) {
      const { error } = await s.from("campus_employer_partners").insert({ recruiter_id: id, university: UNIVERSITY, notes: "Sample data" })
      if (error) throw new Error(`campus_employer_partners: ${error.message}`)
    }
    if (withJobs) {
      const { data: have } = await s.from("jobs").select("title").eq("recruiter_id", id)
      const titles = new Set((have || []).map((j) => j.title))
      for (const { _key, ...job } of e.jobs) {
        if (titles.has(job.title)) continue
        const { error } = await s.from("jobs").insert({ recruiter_id: id, ...job })
        if (error) throw new Error(`jobs (${e.company.company_name}): ${error.message}`)
        jobsMade++
      }
    }
  }

  console.log(`\nDone: ${students.length} students, ${alumni.length} alumni, ${employers.length} employers${withJobs ? `, ${jobsMade} new jobs waiting in CDC Approvals` : ""}.`)
  console.log(
    process.env.SEED_PASSWORD
      ? "Sign in as any sample account with SEED_PASSWORD."
      : "Sample accounts have random passwords. Set SEED_PASSWORD and re-run to sign in as one."
  )
  console.log("Remove everything later with: --remove --confirm")
}

try {
  if (remove) await removeAll()
  else await seed()
} catch (err) {
  console.error(`\nStopped: ${err instanceof Error ? err.message : err}`)
  console.error("Nothing is half-deleted: re-running continues where it stopped.")
  process.exit(1)
}
