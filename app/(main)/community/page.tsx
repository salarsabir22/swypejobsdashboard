import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { redirect } from "next/navigation"
import Link from "next/link"
import { MessageCircle } from "lucide-react"
import { DiscoverHeader } from "@/components/discover"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { RoomRules } from "@/components/community/RoomRules"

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
    <div className="space-y-8">
      <DiscoverHeader
        title="Community"
        description={
          <>
            Rooms for questions and tips.{" "}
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

      {channelTotal ? <RoomRules className="rounded-2xl border" /> : null}

      {Object.entries(byCategory).map(([category, chans]) => {
        const meta = CATEGORY_META[category] || { description: "" }
        return (
          <div key={category} className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">{categoryLabel(category)}</h2>
              {meta.description ? <p className="mt-0.5 text-sm text-sj-muted">{meta.description}</p> : null}
            </div>

            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
              {chans.map((channel) => (
                <li key={channel.id}>
                  <Link
                    href={`/community/${channel.id}`}
                    className="flex h-full flex-col gap-1 rounded-2xl border border-sj-line bg-white p-4 transition-colors hover:border-sj-line-2 hover:bg-sj-lav-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words font-semibold text-sj-ink"># {channel.name}</span>
                      {joinedIds.has(channel.id) ? (
                        <Badge variant="secondary" className="shrink-0">
                          Joined
                        </Badge>
                      ) : null}
                    </span>
                    {channel.description ? <span className="line-clamp-2 text-sm text-sj-muted">{channel.description}</span> : null}
                    <span className="mt-auto pt-1.5 text-[0.8125rem] text-sj-muted">
                      {channel.memberCount} member{channel.memberCount !== 1 ? "s" : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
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
              <h2 className="font-heading text-lg font-semibold text-foreground">No rooms yet</h2>
              <p className="font-body text-sm leading-relaxed text-muted-foreground">
                Rooms show up here once they are set up. Until then, the feed is open.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
