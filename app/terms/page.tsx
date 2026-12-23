/*
 * LEGAL REVIEW REQUIRED (DEV-60): these Terms were drafted by engineering for SwypeJobs and
 * have NOT been reviewed by a lawyer. Before relying on them, have counsel check every
 * section, fill in each [bracketed placeholder] (legal name, registration, address, governing
 * law, contact), and then bump LEGAL_VERSION in lib/legal.ts so new signups record the change.
 */
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { LEGAL_VERSION, PRIVACY_URL } from "@/lib/legal"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for using SwypeJobs as a student, graduate, employer, recruiter or career office.",
}

const LAST_UPDATED = new Date(`${LEGAL_VERSION}T00:00:00Z`).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

type Section = { id: string; title: string; body: ReactNode }

const SECTIONS: Section[] = [
  {
    id: "about",
    title: "About these Terms",
    body: (
      <>
        <p>
          These Terms of Service (&quot;Terms&quot;) are an agreement between you and [Company legal name]
          (&quot;SwypeJobs&quot;, &quot;we&quot;, &quot;us&quot;), the operator of the SwypeJobs website, dashboard and
          apps (together, the &quot;Service&quot;). They apply whenever you visit, sign up for or use the Service.
        </p>
        <p>
          By ticking the box at signup, or by using the Service, you agree to these Terms and to our{" "}
          <a href={PRIVACY_URL}>Privacy Policy</a>. If you use the Service for an organisation (for example an
          employer or a university), you confirm you are allowed to accept these Terms for it, and
          &quot;you&quot; includes that organisation.
        </p>
        <p>If you do not agree, do not use the Service.</p>
      </>
    ),
  },
  {
    id: "service",
    title: "What SwypeJobs does",
    body: (
      <>
        <p>
          SwypeJobs connects students, graduates and alumni with employers, and gives university career
          offices tools to support their students. Through the Service, people can create profiles, browse and
          swipe on jobs, apply, message each other, schedule interviews, and publish events and announcements.
        </p>
        <p>
          We provide the platform only. We are not an employment agency, we are not a party to any job offer or
          employment contract, and we do not guarantee that any candidate will be hired or that any role will be
          filled.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and eligibility",
    body: (
      <>
        <p>
          You must be at least 16 years old, or the minimum age to work or to agree to these Terms where you live,
          whichever is higher. You must give accurate information when you sign up and keep it up to date.
        </p>
        <p>
          We verify new accounts with a one-time code sent to your email. You are responsible for keeping your
          password and sign-in codes private and for everything done through your account. Tell us straight away
          at [support email] if you think someone else has accessed it.
        </p>
        <p>One person may hold one personal account. Accounts may not be sold, shared or transferred.</p>
      </>
    ),
  },
  {
    id: "roles",
    title: "Account types",
    body: (
      <>
        <h3>Students, graduates and alumni</h3>
        <p>
          You can build a profile (education, skills, experience, CV, photo and optional intro video), discover
          and apply to jobs, and message employers who engage with you. You decide what goes on your profile.
          When you apply to a job, the employer receives the profile and documents you share with that
          application. If you are linked to a university, its career office may see your profile and placement
          activity as described in the Privacy Policy.
        </p>
        <h3>Employers and recruiters</h3>
        <p>
          You can create a company page, post jobs, review and rank applicants, message candidates and schedule
          interviews. Employer accounts may be reviewed before you can post. You must represent a real
          organisation that is genuinely hiring, and you are responsible for your team members&apos; use of the
          Service. Candidate information you receive may be used only to assess and recruit for the roles you
          posted, and must be handled in line with applicable data-protection and employment laws.
        </p>
        <h3>University career offices</h3>
        <p>
          Career office accounts are created by invitation or through a university&apos;s sign-in. Staff can manage
          student and employer relationships, publish events and announcements, and view placement reports for
          their institution. You must use student data only for career services at your institution and follow
          your institution&apos;s own data policies.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>When using the Service you must not:</p>
        <ul>
          <li>give false information, impersonate anyone, or misrepresent your qualifications or organisation;</li>
          <li>harass, threaten, discriminate against or abuse anyone, or send spam or unsolicited promotions;</li>
          <li>ask candidates for fees of any kind, or post pyramid schemes, scams or &quot;pay to apply&quot; offers;</li>
          <li>collect, scrape or export other users&apos; data except through features we provide for that purpose;</li>
          <li>upload malware, probe or break our security, or overload or interfere with the Service;</li>
          <li>use the Service to break any law, including employment, anti-discrimination and privacy laws;</li>
          <li>copy, resell or build a competing product from the Service or its content.</li>
        </ul>
      </>
    ),
  },
  {
    id: "job-postings",
    title: "Job postings",
    body: (
      <>
        <p>
          Every job you post must be a real, currently open position that you are authorised to fill. Postings
          must describe the role, location and type of work accurately, must not discriminate unlawfully, and must
          comply with the law where the job is based. Unpaid roles must be clearly labelled and lawful.
        </p>
        <p>
          We may review, edit for format, hide or remove any posting, and suspend posting rights, if we believe a
          posting breaks these Terms or may harm candidates.
        </p>
      </>
    ),
  },
  {
    id: "content",
    title: "Your content",
    body: (
      <>
        <p>
          You keep ownership of what you add to the Service, such as profiles, CVs, videos, job posts, messages
          and company information (&quot;Your Content&quot;). You give us a worldwide, non-exclusive, royalty-free
          licence to host, store, copy, display and process Your Content only as needed to run, secure and improve
          the Service and to show it to the people you share it with. This licence ends when Your Content is
          deleted, except for backups kept for a limited time and content others already received (for example,
          a message you sent).
        </p>
        <p>
          You are responsible for Your Content and confirm you have the rights to share it. We may remove content
          that breaks these Terms or the law.
        </p>
        <p>
          Some features use automated tools, including AI, to suggest matches or rank applicants. These are aids
          only: employers make their own hiring decisions and should review candidates themselves.
        </p>
      </>
    ),
  },
  {
    id: "privacy",
    title: "Privacy",
    body: (
      <p>
        Our <a href={PRIVACY_URL}>Privacy Policy</a> explains what personal information we collect, how we use and
        share it, and your rights. It forms part of these Terms. You can manage email notifications and delete your
        account from your account settings.
      </p>
    ),
  },
  {
    id: "plans",
    title: "Plans, limits and payments",
    body: (
      <>
        <p>
          The Service is free for students, graduates and alumni. Employers can use a free plan or a paid plan.
          Each plan has the features and limits shown on our pricing page at the time you choose it (for example,
          the number of active job posts or team seats). We may change plans, features and limits, and we will
          give paying customers reasonable notice of changes that reduce what they pay for.
        </p>
        <p>
          Paid plans are billed in advance for each billing period through our payment provider, at the price
          shown when you buy, plus any applicable taxes. Unless you cancel before the end of a period, paid plans
          renew automatically. You can cancel at any time; your plan stays active until the end of the period you
          paid for. Except where the law requires otherwise, payments are non-refundable. If a payment fails, we
          may move your account to the free plan.
        </p>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "Third-party services",
    body: (
      <p>
        The Service can connect to services run by others, such as Google sign-in, Google Calendar, WhatsApp and
        email providers. Your use of those services is governed by their own terms, and we are not responsible for
        them.
      </p>
    ),
  },
  {
    id: "ip",
    title: "Our intellectual property",
    body: (
      <p>
        The Service, including its software, design, name and logos, belongs to SwypeJobs or its licensors. We give
        you a personal, non-transferable, revocable right to use the Service under these Terms. Nothing here gives
        you any other right to our intellectual property. If you send us feedback, we may use it without owing you
        anything.
      </p>
    ),
  },
  {
    id: "termination",
    title: "Suspension and termination",
    body: (
      <>
        <p>
          You can stop using the Service and delete your account at any time from your account settings.
        </p>
        <p>
          We may suspend or close your account, or remove access to features, if you break these Terms, if we must
          do so by law, or if your use creates risk or harm for other users or for us. Where reasonable, we will
          tell you why and give you a chance to respond. Sections that by their nature should continue (such as
          content licences already granted, payment obligations, disclaimers and limits of liability) survive
          termination.
        </p>
      </>
    ),
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    body: (
      <p>
        The Service is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent the law allows, we
        make no promises that it will be uninterrupted, error-free or secure, or about the accuracy of any job,
        profile or other content posted by users. We do not vet every user or posting; take care before sharing
        personal or financial information with anyone you meet through the Service.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: (
      <>
        <p>
          To the fullest extent the law allows, SwypeJobs will not be liable for any indirect, incidental, special
          or consequential losses, or for lost profits, revenue, data or opportunities, arising from your use of the
          Service or from dealings between users.
        </p>
        <p>
          Our total liability for any claim relating to the Service is limited to the greater of the amount you paid
          us in the 12 months before the claim and [amount and currency]. Nothing in these Terms limits liability
          that cannot be limited by law.
        </p>
        <p>
          You agree to compensate us for claims and costs arising from your breach of these Terms or from Your
          Content, to the extent caused by you.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to these Terms",
    body: (
      <p>
        We may update these Terms. The date at the top shows the latest version. If a change is significant, we will
        tell you by email or in the Service before it takes effect. If you keep using the Service after that, you
        accept the updated Terms; if you do not agree, you can delete your account.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law and disputes",
    body: (
      <p>
        These Terms are governed by the laws of [governing law jurisdiction]. Disputes will be handled by the courts
        of [courts / city], unless the law where you live gives you the right to bring a claim locally. We encourage
        you to contact us first so we can try to resolve any issue informally.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        [Company legal name], [registered address], [company registration number].
        <br />
        Questions about these Terms: [legal contact email]. Account help: [support email].
      </p>
    ),
  },
]

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-white px-5 py-14 text-sj-ink sm:py-20">
      <article className="mx-auto max-w-2xl">
        <Link href="/" className="text-sm font-semibold text-sj-muted underline underline-offset-2 hover:text-sj-ink">
          SwypeJobs
        </Link>
        <h1 className="mt-6 font-display text-[2.5rem] font-bold leading-[1.05] tracking-[-0.035em]">Terms of Service</h1>
        <p className="mt-3 text-sm text-sj-muted">
          Last updated <time dateTime={LEGAL_VERSION}>{LAST_UPDATED}</time>
        </p>

        <nav aria-label="Sections" className="mt-10 rounded-2xl border border-sj-line-2 p-5">
          <p className="text-sm font-semibold">Contents</p>
          <ol className="mt-3 grid list-decimal gap-x-8 gap-y-1.5 pl-5 text-sm text-sj-muted sm:grid-cols-2">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="hover:text-sj-ink hover:underline">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-12 space-y-12 text-[0.9375rem] leading-7 text-sj-ink-2 [&_a]:font-medium [&_a]:text-sj-ink [&_a]:underline [&_a]:underline-offset-2 [&_h3]:mt-5 [&_h3]:font-semibold [&_h3]:text-sj-ink [&_li]:pl-1 [&_p+p]:mt-4 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
          {SECTIONS.map((section, index) => (
            <section key={section.id} id={section.id} className="scroll-mt-8">
              <h2 className="mb-4 font-display text-xl font-bold tracking-[-0.02em] text-sj-ink">
                {index + 1}. {section.title}
              </h2>
              {section.body}
            </section>
          ))}
        </div>
      </article>
    </main>
  )
}
