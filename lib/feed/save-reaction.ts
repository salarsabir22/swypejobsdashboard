import type { SupabaseClient } from "@supabase/supabase-js"
import type { FeedReactionId } from "@/lib/feed/reactions"

/**
 * Save, change or remove (null) someone's reaction. Returns false when it wasn't saved, so the
 * caller can put the old one back instead of showing a reaction that vanishes on reload (DEV-16).
 */
export async function saveReaction(
  supabase: SupabaseClient,
  { postId, userId, reaction, existing }: { postId: string; userId: string; reaction: FeedReactionId | null; existing: boolean }
): Promise<boolean> {
  const likes = () => supabase.from("feed_post_likes")
  const remove = () => likes().delete().eq("post_id", postId).eq("user_id", userId)

  if (!reaction) return !(await remove()).error

  if (existing) {
    // Without permission to update, the database changes nothing and reports no error: check the row came back.
    const { data, error } = await likes().update({ reaction }).eq("post_id", postId).eq("user_id", userId).select("post_id")
    if (!error && data?.length) return true
    if ((await remove()).error) return false
  }

  const { error } = await likes().insert({ post_id: postId, user_id: userId, reaction })
  if (!error) return true
  // Older databases have likes but no reaction column.
  if (!/column/i.test(error.message)) return false
  return !(await likes().insert({ post_id: postId, user_id: userId })).error
}
