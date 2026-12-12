import { redirect } from "next/navigation"
import { PRIVACY_URL } from "@/lib/legal"

export default function PrivacyPage() {
  redirect(PRIVACY_URL)
}
