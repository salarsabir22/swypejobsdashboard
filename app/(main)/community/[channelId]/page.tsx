import dynamic from "next/dynamic"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Users } from "lucide-react"
import { JoinChannelButton } from "./JoinChannelButton"
import { ChannelChatSkeleton } from "@/components/skeletons"
import { RoomRules } from "@/components/community/RoomRules"
import { cn } from "@/lib/utils"

const ChannelChat = dynamic(() => import("@/components/community/ChannelChat").then((m) => m.ChannelChat), {
  loading: () => <ChannelChatSkeleton />,
})

export default async function ChannelPage({ params }: { params: Promise<{ channelId: string }> }) {
  const { channelId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const { data: channel } = await supabase
    .from("community_channels")
    .select("id, name, description")
    .eq("id", channelId)
    .single()
  if (!channel) notFound()

  const [{ data: myRooms }, { count: memberCount }, { data: rooms }] = await Promise.all([
    supabase.from("channel_members").select("channel_id").eq("user_id", user.id).limit(80),
    // RLS only shows a user their own membership, so the total needs the service role (a count only).
    createAdminClient().from("channel_members").select("user_id", { count: "exact", head: true }).eq("channel_id", channelId),
    supabase.from("community_channels").select("id, name").order("name").limit(80),
  ])
  const joined = new Set((myRooms || []).map((row) => row.channel_id as string))
  const isMember = joined.has(channelId)
  const roomGroups = [
    { label: "Your rooms", rows: (rooms || []).filter((room) => joined.has(room.id)) },
    { label: "More rooms", rows: (rooms || []).filter((room) => !joined.has(room.id)) },
  ].filter((group) => group.rows.length)

  return (
    <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Rooms" className="hidden max-h-[calc(100dvh-10rem)] space-y-4 overflow-y-auto p-0.5 lg:block">
        {roomGroups.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 pb-1.5 text-[0.8125rem] font-semibold text-sj-muted">{group.label}</p>
            <ul className="space-y-0.5">
              {group.rows.map((room) => (
                <li key={room.id}>
                  <Link
                    href={`/community/${room.id}`}
                    aria-current={room.id === channelId ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center rounded-xl px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      room.id === channelId ? "bg-sj-lav font-semibold text-sj-violet-deep" : "text-sj-ink hover:bg-sj-lav-2"
                    )}
                  >
                    <span className="truncate"># {room.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

    <div className="flex h-[calc(100dvh-11.25rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-sj-line bg-white lg:h-[calc(100dvh-10rem)]">
      <div className="z-10 flex shrink-0 items-center gap-3 border-b border-sj-line px-4 py-3.5">
        <Link
          href="/community"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-sj-line text-sj-ink transition-colors hover:bg-sj-lav-2 sm:size-9"
          aria-label="Back to community"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-bold tracking-[-0.02em] text-sj-ink"># {channel.name}</h1>
          <p className="line-clamp-1 text-[0.8125rem] text-sj-muted">
            {memberCount ?? 0} {memberCount === 1 ? "member" : "members"}
            {channel.description ? ` · ${channel.description}` : ""}
          </p>
        </div>
        {/* Non-members get one Join, in the middle of the page; the header only offers Leave. */}
        {isMember ? <JoinChannelButton channelId={channelId} isMember userId={user.id} /> : null}
      </div>
      <RoomRules className="shrink-0 border-b" />

      {isMember ? (
        <ChannelChat channelId={channelId} currentUserId={user.id} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-muted/40">
            <Users className="h-7 w-7 text-muted-foreground" />
          </div>
          <div className="max-w-sm space-y-2">
            <h2 className="font-heading text-lg font-semibold text-foreground"># {channel.name}</h2>
            <p className="font-body text-sm text-muted-foreground">
              {channel.description || "Join to view history and post messages."}
            </p>
          </div>
          <JoinChannelButton channelId={channelId} isMember={false} userId={user.id} showLabel />
        </div>
      )}
    </div>
    </div>
  )
}
