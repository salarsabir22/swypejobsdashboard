/**
 * Password rule shared by signup and reset. Keep the hint text and the check in one place so
 * they never disagree. (Also turn on "leaked password protection" and a minimum length of 10
 * in Supabase → Authentication → Policies, so the server enforces the same rule.)
 */
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters. A short phrase is easiest to remember.`

const COMMON = new Set([
  "1234567890",
  "12345678910",
  "0123456789",
  "qwertyuiop",
  "password12",
  "password123",
  "iloveyou12",
  "pakistan123",
  "pakistan12",
  "asdfghjkl1",
  "abcdefghij",
  "aaaaaaaaaa",
  "1111111111",
  "swypejobs1",
  "swypejobs123",
])

export function passwordError(password: string, email?: string) {
  if (!password) return "Password is required"
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters`
  const lower = password.toLowerCase()
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return "This password is too common. Try a short phrase."
  const local = email?.split("@")[0]?.toLowerCase()
  if (local && local.length >= 4 && lower.includes(local)) return "Don’t use your email in your password"
  return null
}
