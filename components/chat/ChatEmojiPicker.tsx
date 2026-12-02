"use client"

import { useState } from "react"
import EmojiPicker, { Theme } from "emoji-picker-react"
import { Smile } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export function ChatEmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-10 w-10 rounded-xl text-muted-foreground"
          aria-label="Add emoji"
          aria-expanded={open}
        >
          <Smile className="h-[22px] w-[22px]" strokeWidth={1.75} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        sticky="partial"
        aria-label="Emoji picker"
        className="z-[100] w-[352px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-xl"
      >
        <EmojiPicker
          onEmojiClick={(emoji) => {
            onPick(emoji.emoji)
            setOpen(false)
          }}
          width="100%"
          height="min(360px, calc(100dvh - 2rem))"
          theme={Theme.LIGHT}
          lazyLoadEmojis
          previewConfig={{ showPreview: false }}
        />
      </PopoverContent>
    </Popover>
  )
}
