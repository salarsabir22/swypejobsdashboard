export function profileMediaPath(userId: string, kind: "avatar" | "cover" | "logo") {
  return `${userId}/${kind}-${crypto.randomUUID()}`
}
