export function onboardingProfileUpdate({
  bio,
  avatarUrl,
  coverUrl,
  profileVideoUrl,
}: {
  bio: string
  avatarUrl?: string
  coverUrl?: string
  profileVideoUrl?: string
}) {
  return {
    bio,
    ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    ...(coverUrl ? { cover_url: coverUrl } : {}),
    ...(profileVideoUrl ? { profile_video_url: profileVideoUrl } : {}),
  }
}
