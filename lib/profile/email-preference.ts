import type { SupabaseClient } from "@supabase/supabase-js"

/** Saved email switch. Missing column or no row means opted in, the same rule the mailer uses. */
export async function loadEmailPreference(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("profiles").select("email_notifications").eq("id", userId).maybeSingle()
  if (error) return true
  return (data as { email_notifications?: boolean | null } | null)?.email_notifications !== false
}
