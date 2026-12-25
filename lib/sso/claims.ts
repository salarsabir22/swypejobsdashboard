type SsoClaims = {
  email: string
  fullName: string
  subject: string
}

export function claimsFromOidcProfile(profile: Record<string, unknown>): SsoClaims {
  const emailRaw = profile.email || profile.preferred_username || profile.upn
  const email = typeof emailRaw === "string" ? emailRaw.toLowerCase() : ""
  if (!email) throw new Error("IoBM sign-in did not include an email address.")
  const given = typeof profile.given_name === "string" ? profile.given_name : ""
  const family = typeof profile.family_name === "string" ? profile.family_name : ""
  const name = typeof profile.name === "string" ? profile.name : [given, family].filter(Boolean).join(" ")
  const subject = typeof profile.sub === "string" ? profile.sub : email
  return { email, fullName: name, subject }
}
