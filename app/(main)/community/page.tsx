import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Hash, Users, MessageCircle } from "lucide-react"
import { DiscoverHeader } from "@/components/discover"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

const CATEGORY_META: Record<string, { description: string }> = {
  tech: { description: "Engineering, infrastructure, and developer tools." },
  design: { description: "Product design, UX, and creative work." },
  finance: { description: "Markets, fintech, and investing." },
  marketing: { description: "Growth, brand, and go-to-market." },
  data: { description: "Analytics, data science, and ML." },
  startup: { description: "Founders, funding, and company building." },
  general: { description: "General discussion and introductions." },
  career: { description: "Hiring, interviews, and career progression." },
}

function categoryLabel(slug: string) {
  return slug.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

export default async function CommunityPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const [{ data: channels }, { data: memberships }, { data: memberRows }] = await Promise.all([
    supabase.from("community_channels").select("id, name, category, description").order("name").limit(80),
    supabase.from("channel_members").select("channel_id").eq("user_id", user.id).limit(80),
    // RLS only shows a user their own memberships; counts need every row (ids only, no user data leaves the server).
    createAdminClient().from("channel_members").select("channel_id").limit(20000),
  ])

  const joinedIds = new Set(memberships?.map((m) => m.channel_id) || [])
  const memberCountByChannel = new Map<string, number>()
  for (const row of memberRows || []) {
    const id = row.channel_id as string
    memberCountByChannel.set(id, (memberCountByChannel.get(id) || 0) + 1)
  }

  const joinedCount = joinedIds.size

  type Ch = NonNullable<typeof channels>[number] & { memberCount: number }
  const withCounts: Ch[] = (channels || []).map((ch) => ({
    ...ch,
    memberCount: memberCountByChannel.get(ch.id) || 0,
  }))

  const byCategory = withCounts.reduce((acc: Record<string, Ch[]>, ch) => {
    const cat = ch.category || "general"
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(ch)
    return acc
  }, {})

  for (const cat of Object.keys(byCategory)) {
    byCategory[cat].sort((a, b) => b.memberCount - a.memberCount)
  }

  const channelTotal = withCounts.length

  return (
    <div className="space-y-10">
      <DiscoverHeader
        title="Community"
        description={
          <>
            Rooms for questions and tips. Be kind, no job spam. {channelTotal} room{channelTotal !== 1 ? "s" : ""}
            {joinedCount > 0 ? <> · {joinedCount} joined</> : null} ·{" "}
            <Link href="/feed" className="font-semibold text-sj-ink underline-offset-2 hover:underline">
              Open the feed →
            </Link>
          </>
        }
        action={
          joinedCount > 0 ? (
            <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
              {joinedCount} joined
            </Badge>
          ) : null
        }
      />

      {Object.entries(byCategory).map(([category, chans]) => {
        const meta = CATEGORY_META[category] || { description: "" }
        return (
          <div key={category} className="space-y-4">
            <div className="flex flex-wrap items-start gap-3 border-b border-border pb-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">{categoryLabel(category)}</h2>
                {meta.description ? (
                  <p className="font-body mt-1 text-sm text-muted-foreground">{meta.description}</p>
                ) : null}
              </div>
              <span className="font-data text-[10px] text-muted-foreground">
                {chans.length} channel{chans.length !== 1 ? "s" : ""}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
              {chans.map((channel) => {
                const memberCount = channel.memberCount
                const isJoined = joinedIds.has(channel.id)
                const isPopular = memberCount >= 5

                return (
                  <Link key={channel.id} href={`/community/${channel.id}`} className="group block h-full">
                    <Card
                      className={cn(
                        "relative h-full overflow-hidden border-border shadow-sm transition-colors",
                        "hover:border-border hover:bg-sj-lav-2"
                      )}
                    >
                      {isJoined ? (
                        <div className="absolute left-0 top-0 h-full w-0.5 bg-foreground/20" aria-hidden />
                      ) : null}
                      <CardContent className="flex gap-4 p-5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/30">
                          <Hash className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-heading text-sm font-semibold text-foreground truncate group-hover:text-primary">
                              #{channel.name}
                            </p>
                            {isJoined ? (
                              <Badge variant="secondary" className="text-xs">
                                Joined
                              </Badge>
                            ) : null}
                            {isPopular && !isJoined ? (
                              <Badge variant="outline" className="font-data text-[9px] text-muted-foreground">
                                Active
                              </Badge>
                            ) : null}
                          </div>
                          {channel.description ? (
                            <p className="font-body mt-1 line-clamp-2 text-xs text-muted-foreground">{channel.description}</p>
                          ) : null}
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-data text-[10px] text-muted-foreground">
                              <Users className="h-3 w-3" />
                              {memberCount} member{memberCount !== 1 ? "s" : ""}
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                )
              })}
            </div>
          </div>
        )
      })}

      {!channelTotal ? (
        <Card className="border-dashed border-border bg-muted/20 shadow-none">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-14 text-center sm:py-16">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-muted/30">
              <MessageCircle className="h-7 w-7 text-muted-foreground" strokeWidth={1.5} />
            </div>
            <div className="max-w-md space-y-2">
              <h2 className="font-heading text-lg font-semibold text-foreground">No channels</h2>
              <p className="font-body text-sm leading-relaxed text-muted-foreground">
                None are set up yet. Contact your administrator if you expected to see channels here.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
