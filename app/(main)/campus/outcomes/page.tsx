import Link from "next/link"
import { campusReportData } from "@/lib/campus/page-data"
import { campusQueryHref } from "@/lib/campus/reports"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { BreakdownList } from "@/components/campus/BreakdownList"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { SourceBadge } from "@/components/campus/SourceBadge"
import { DiscoverStatStrip } from "@/components/discover"
import { fmtSmallCell, SMALL_CELL } from "@/lib/campus/privacy"
import { fmtNum, fmtPct, fmtSourced } from "@/lib/campus/format"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatPkDate } from "@/lib/datetime"

/** Placed ÷ students, or nothing when the count behind it is too small to show. */
function placementRate(placed: number, students: number) {
  if (!students || (placed > 0 && placed < SMALL_CELL)) return null
  return `${Math.round((placed / students) * 100)}%`
}

export default async function CampusOutcomesPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const snapshot = await campusReportData(searchParams)
  const { outcomes, period } = snapshot
  // The range buttons scope platform hires, offers and placements (DEV-42). Survey records have
  // no date, so they only count under All time.
  const allTime = period.days == null && !period.from && !period.to
  const windowLabel = allTime ? "all time" : period.shortLabel.toLowerCase()
  const allProgrammes = snapshot.engagement.byProgramme || []
  const programmes = allProgrammes.filter((row) => row.students >= SMALL_CELL).slice(0, 15)
  const registered = allProgrammes.reduce((sum, row) => sum + row.students, 0)
  const placedOf = (row: (typeof allProgrammes)[number]) => row.placedInPeriod ?? row.placed ?? 0
  const placedRegistered = allProgrammes.reduce((sum, row) => sum + placedOf(row), 0)
  const registeredRate = placementRate(placedRegistered, registered)
  const topHiring = outcomes.topHiring || []
  const placedInPeriod = outcomes.placedInPeriod ?? outcomes.placedStudents

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="outcomes"
      title="Student outcomes"
      description="First-destination status at graduation, 3, 6, and 12 months. Until a survey file is imported, graduation uses a platform proxy from hired / seeking / inactive seniors."
    >
      <DiscoverStatStrip
        columns={4}
        items={[
          {
            label: allTime ? "Students placed" : `Students placed · ${period.shortLabel}`,
            value: fmtNum(placedInPeriod),
            sub: [
              registered
                ? `${fmtSmallCell(placedRegistered)} of ${fmtNum(registered)} registered students${registeredRate ? ` (${registeredRate})` : ""}`
                : null,
              allTime ? null : `${fmtNum(outcomes.placedStudents)} all time`,
            ]
              .filter(Boolean)
              .join(" · ") || undefined,
          },
          {
            label: "Median starting salary",
            value: outcomes.medianSalary ? fmtSourced(outcomes.medianSalary) : "—",
            sub: outcomes.medianSalary?.n ? `From ${fmtNum(outcomes.medianSalary.n)} survey records · all time` : "No salary records yet",
          },
          {
            label: "Median days to first offer",
            value: fmtSourced(outcomes.timeToFirstOfferDays),
            sub: `From joining SwypeJobs · offers ${windowLabel}`,
          },
          {
            label: "Intern → full-time",
            value: fmtSourced(outcomes.internshipConversion, "pct"),
            sub: `${fmtSourced(outcomes.internshipParticipation, "pct")} of students applied to an internship`,
          },
        ]}
      />

      <section className="overflow-hidden rounded-2xl border border-sj-line bg-white" aria-labelledby="outcomes-by-programme">
        <h2 id="outcomes-by-programme" className="border-b border-sj-line px-5 py-4 font-heading text-lg font-semibold">
          Outcomes by programme
        </h2>
        {programmes.length ? (
          <Table className="max-md:min-w-0 max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
            <TableHeader>
              <TableRow>
                <TableHead>Programme</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Placed</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Median salary</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {programmes.map((row) => {
                const placed = placedOf(row)
                const salary = outcomes.salariesByMajor.find((s) => s.group === row.programme)
                return (
                  <TableRow key={row.programme}>
                    <TableCell className="font-medium text-sj-ink">{row.programme}</TableCell>
                    <TableCell className="text-right tabular-nums text-sj-ink-2">{fmtNum(row.students)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sj-ink-2">{fmtSmallCell(placed)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sj-ink-2">{placementRate(placed, row.students) ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums text-sj-ink-2">
                      {salary && salary.n >= SMALL_CELL ? fmtNum(salary.median) : "—"}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
          <p className="px-5 py-6 text-sm text-sj-ink-2">No programme has {SMALL_CELL} or more students yet.</p>
        )}
        <p className="border-t border-sj-line px-5 py-3.5 text-[0.8125rem] text-sj-muted">
          Placed = hired through SwypeJobs ({windowLabel}){allTime ? ", or a survey record of a job or further study" : ""}. Each student counts once.
          Survey records have no date, so they count under All time only.
          Programmes with fewer than {SMALL_CELL} students are left out. Rates and salaries based on fewer than {SMALL_CELL} people show as —.
        </p>
      </section>

      {topHiring.length ? (
        <section className="overflow-hidden rounded-2xl border border-sj-line bg-white" aria-labelledby="top-hiring">
          <h2 id="top-hiring" className="border-b border-sj-line px-5 py-4 font-heading text-lg font-semibold">
            Top hiring employers <span className="text-sm font-normal text-sj-muted">· {windowLabel}</span>
          </h2>
          <Table className="max-md:min-w-0">
            <TableHeader>
              <TableRow>
                <TableHead>Employer</TableHead>
                <TableHead className="text-right">Hires on SwypeJobs</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topHiring.map((row, index) => (
                <TableRow key={`${row.name}-${index}`}>
                  <TableCell className="font-medium text-sj-ink">{row.name}</TableCell>
                  <TableCell className="text-right tabular-nums text-sj-ink-2">{fmtNum(row.hires)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {snapshot.outcomes.slices.map((slice) => (
          <DashboardPanel
            key={slice.checkpoint}
            title={slice.checkpoint === "graduation" ? "At graduation" : slice.checkpoint.replace("mo", " months")}
            badge={`${slice.n} records`}
          >
            <div className="mb-3">
              <SourceBadge source={slice.source} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-[0.875rem]">
              <div>
                <dt className="text-muted-foreground">Employed</dt>
                <dd className="text-[1.4rem] font-semibold tabular-nums">{slice.employed}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Grad school</dt>
                <dd className="text-[1.4rem] font-semibold tabular-nums">{slice.gradSchool}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Still seeking</dt>
                <dd className="text-[1.4rem] font-semibold tabular-nums">{slice.stillSeeking}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Not seeking</dt>
                <dd className="text-[1.4rem] font-semibold tabular-nums">{slice.notSeeking}</dd>
              </div>
            </dl>
          </DashboardPanel>
        ))}
      </div>

      <div id="placements">
        <DashboardPanel
          title="Placements"
          description={`One row per student, newest placement first, ${allTime ? "for all dates" : `for ${windowLabel}`}. Platform rows come from matches marked hired; survey rows come from first-destination records${allTime ? "" : " and show under All time"}.`}
          badge={`${placedInPeriod}${placedInPeriod > snapshot.outcomes.placements.length ? ` (first ${snapshot.outcomes.placements.length})` : ""}`}
        >
          {snapshot.outcomes.placements.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Major / class</TableHead>
                  <TableHead>Employer</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Recorded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snapshot.outcomes.placements.map((row, index) => (
                  <TableRow key={`${row.studentId}-${row.employer}-${index}`}>
                    <TableCell>
                      <Link
                        href={campusQueryHref(`/campus/people?q=${encodeURIComponent(row.student)}`, snapshot)}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {row.student}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {[row.major, row.year].filter(Boolean).join(" · ") || "—"}
                    </TableCell>
                    <TableCell>
                      {row.employer}
                      {row.otherRecords ? (
                        <span className="block text-xs text-muted-foreground">
                          +{row.otherRecords} other record{row.otherRecords === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{row.role || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{row.location || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {row.date ? formatPkDate(row.date) : "Survey record"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-[0.875rem] text-muted-foreground">
              {allTime
                ? "No placement is recorded yet. A row appears here when a match is marked hired or a first-destination survey is imported."
                : `No placement recorded ${windowLabel}. Choose a longer range or All time to see earlier placements.`}
            </p>
          )}
        </DashboardPanel>
      </div>

      <DashboardPanel title="Starting salary by major" description="Average and median from survey/verified records only.">
        {snapshot.outcomes.salariesByMajor.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Major</TableHead>
                <TableHead>Average</TableHead>
                <TableHead>Median</TableHead>
                <TableHead>n</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {snapshot.outcomes.salariesByMajor.map((row) => (
                <TableRow key={row.group}>
                  <TableCell>{row.group}</TableCell>
                  <TableCell className="tabular-nums">{fmtNum(row.average)}</TableCell>
                  <TableCell className="tabular-nums">{fmtNum(row.median)}</TableCell>
                  <TableCell className="tabular-nums">{row.n}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">No salary file yet. Import first-destination salaries to unlock averages by major, college, and degree level.</p>
        )}
      </DashboardPanel>

      {snapshot.outcomes.salariesByCollege.length ? (
        <DashboardPanel title="Starting salary by college">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>College</TableHead>
                <TableHead>Average</TableHead>
                <TableHead>Median</TableHead>
                <TableHead>n</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {snapshot.outcomes.salariesByCollege.map((row) => (
                <TableRow key={row.group}>
                  <TableCell>{row.group}</TableCell>
                  <TableCell className="tabular-nums">{fmtNum(row.average)}</TableCell>
                  <TableCell className="tabular-nums">{fmtNum(row.median)}</TableCell>
                  <TableCell className="tabular-nums">{row.n}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DashboardPanel>
      ) : null}

      {snapshot.outcomes.salariesByDegree.length ? (
        <DashboardPanel title="Salary by degree level">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Level</TableHead>
                <TableHead>Average</TableHead>
                <TableHead>Median</TableHead>
                <TableHead>n</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {snapshot.outcomes.salariesByDegree.map((row) => (
                <TableRow key={row.group}>
                  <TableCell>{row.group}</TableCell>
                  <TableCell className="tabular-nums">{fmtNum(row.average)}</TableCell>
                  <TableCell className="tabular-nums">{fmtNum(row.median)}</TableCell>
                  <TableCell className="tabular-nums">{row.n}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DashboardPanel>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownList title="Industry" rows={snapshot.outcomes.industries} />
        <BreakdownList title="Role" rows={snapshot.outcomes.roles} />
        <BreakdownList title="Geography" rows={snapshot.outcomes.geos} />
        <BreakdownList title="Employer type" description="Startup, mid-size, enterprise, government, nonprofit." rows={snapshot.outcomes.employerTypes} />
      </div>
      <DashboardPanel title="Underemployment" description="Employed graduates in roles that do not require a degree.">
        <p className="text-[2rem] font-semibold tabular-nums">{fmtPct(snapshot.outcomes.underemployed.value)}</p>
        <SourceBadge source={snapshot.outcomes.underemployed.source} />
      </DashboardPanel>
    </CampusFrame>
  )
}
