"use client"

import { useEffect, useRef, useState } from "react"
import { Bold, Italic, Link2, List, Underline } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { normalizeEmailLink } from "@/lib/bulk-email"
import { cn } from "@/lib/utils"

const COMMANDS = [
  { command: "bold", label: "הדגשה", icon: Bold },
  { command: "italic", label: "נטייה", icon: Italic },
  { command: "underline", label: "קו תחתון", icon: Underline },
  { command: "insertUnorderedList", label: "רשימת תבליטים", icon: List },
] as const

const toolClass =
  "inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"

/** עורך טקסט עשיר בסיסי ב-RTL. initialHtml נקרא רק בטעינה */
export function EmailBodyEditor({
  initialHtml,
  onChange,
  disabled,
  labelledBy,
}: {
  initialHtml: string
  onChange: (html: string) => void
  disabled?: boolean
  labelledBy?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const savedRange = useRef<Range | null>(null)
  const [active, setActive] = useState<string[]>([])
  const [link, setLink] = useState<string | null>(null)

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = initialHtml
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const update = () => {
      const el = ref.current
      const anchor = document.getSelection()?.anchorNode
      if (!el || !anchor || !el.contains(anchor)) return
      setActive(
        COMMANDS.filter((c) => document.queryCommandState(c.command)).map(
          (c) => c.command,
        ),
      )
    }
    document.addEventListener("selectionchange", update)
    return () => document.removeEventListener("selectionchange", update)
  }, [])

  const emit = () => onChange(ref.current?.innerHTML || "")

  const run = (command: string, value?: string) => {
    ref.current?.focus()
    document.execCommand("styleWithCSS", false, "false")
    document.execCommand(command, false, value)
    emit()
  }

  const openLink = () => {
    const el = ref.current
    if (!el) return
    const selection = document.getSelection()
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null
    if (range && el.contains(range.commonAncestorContainer)) {
      savedRange.current = range.cloneRange()
    } else {
      const end = document.createRange()
      end.selectNodeContents(el)
      end.collapse(false)
      savedRange.current = end
    }
    setLink("")
  }

  const applyLink = () => {
    const href = normalizeEmailLink(link || "")
    if (!href) {
      toast.error("כתובת הקישור לא תקינה")
      return
    }
    const el = ref.current
    const range = savedRange.current
    setLink(null)
    if (!el || !range) return
    el.focus()
    const selection = document.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    if (range.collapsed) {
      const a = document.createElement("a")
      a.href = href
      a.textContent = (link || "").trim()
      run("insertHTML", `${a.outerHTML}&nbsp;`)
    } else {
      run("createLink", href)
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-input focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <div
        role="toolbar"
        aria-label="עיצוב טקסט"
        className="flex flex-wrap items-center gap-1 border-b border-border bg-secondary/40 p-1"
      >
        {COMMANDS.map(({ command, label, icon: Icon }) => (
          <button
            key={command}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active.includes(command)}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(command)}
            className={cn(toolClass, active.includes(command) && "bg-primary/15 text-primary")}
          >
            <Icon className="size-4" />
          </button>
        ))}
        <button
          type="button"
          title="הוספת קישור"
          aria-label="הוספת קישור"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={openLink}
          className={toolClass}
        >
          <Link2 className="size-4" />
        </button>
      </div>

      {link !== null ? (
        <div className="flex items-center gap-2 border-b border-border p-2">
          <Input
            autoFocus
            dir="ltr"
            value={link}
            aria-label="כתובת הקישור"
            placeholder="https://"
            className="h-8 flex-1 text-left"
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                applyLink()
              } else if (e.key === "Escape") {
                e.stopPropagation()
                setLink(null)
              }
            }}
          />
          <Button type="button" size="sm" onClick={applyLink}>
            הוסף
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setLink(null)}>
            ביטול
          </Button>
        </div>
      ) : null}

      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-labelledby={labelledBy}
        contentEditable={!disabled}
        suppressContentEditableWarning
        dir="rtl"
        data-placeholder="כתבו כאן את תוכן ההודעה…"
        onInput={emit}
        onDrop={(e) => e.preventDefault()}
        onPaste={(e) => {
          e.preventDefault()
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"))
          emit()
        }}
        className="max-h-72 min-h-40 overflow-y-auto px-3 py-2 text-right text-sm leading-7 break-words outline-none empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)] [&_a]:text-sky-700 [&_a]:underline [&_b]:font-bold [&_ol]:list-decimal [&_ol]:pr-6 [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pr-6"
      />
    </div>
  )
}
