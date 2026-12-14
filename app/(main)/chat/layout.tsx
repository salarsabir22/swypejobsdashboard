import { ChatViewportLock } from "@/components/chat/ChatViewportLock"
import "@/components/chat/chat.css"

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <ChatViewportLock>
      <div className="fixed inset-x-0 top-[var(--app-header-height,3.5rem)] bottom-[var(--app-tabbar-offset)] z-20 overflow-hidden bg-background lg:bottom-0 lg:left-[var(--app-sidebar-width,0px)]">
        {children}
      </div>
    </ChatViewportLock>
  )
}
