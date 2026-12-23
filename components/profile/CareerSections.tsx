import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { formatWorkDates, WORK_KIND_LABEL, WORK_MODE_LABEL, type CareerHistory } from "@/lib/profile/career"

/** Experience, projects and certifications on a shared student profile (/candidates/[id]). */
export function CareerSections({ career }: { career: CareerHistory }) {
  if (!career.work.length && !career.projects.length && !career.certifications.length) return null
  return (
    <Card className="shadow-none">
      <CardContent className="space-y-5 p-5 sm:p-6">
        {career.work.length ? (
          <div>
            <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Experience</h2>
            <ul className="space-y-3">
              {career.work.map((w) => (
                <li key={w.id}>
                  <p className="font-heading text-sm font-semibold">
                    {w.position}
                    <span className="font-normal text-muted-foreground"> · {w.name}</span>
                  </p>
                  <p className="mt-0.5 font-body text-xs text-muted-foreground">
                    {[
                      WORK_KIND_LABEL[w.kind],
                      formatWorkDates(w),
                      w.location,
                      w.workMode ? WORK_MODE_LABEL[w.workMode] : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {w.summary ? <p className="mt-1 font-body text-sm text-foreground/90">{w.summary}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {career.projects.length ? (
          <div>
            <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Projects</h2>
            <ul className="space-y-2">
              {career.projects.map((p) => (
                <li key={p.id}>
                  {p.url ? (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-heading text-sm font-semibold text-primary hover:underline">
                      {p.name}
                    </a>
                  ) : (
                    <p className="font-heading text-sm font-semibold">{p.name}</p>
                  )}
                  {p.description ? <p className="font-body text-sm text-muted-foreground">{p.description}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {career.certifications.length ? (
          <div>
            <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Certifications</h2>
            <div className="flex flex-wrap gap-2">
              {career.certifications.map((c) => (
                <Badge key={c.id} variant="outline" className="font-normal">
                  {c.name}
                  {c.issuer ? <span className="text-muted-foreground"> · {c.issuer}</span> : null}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
