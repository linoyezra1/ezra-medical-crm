"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

export function LeadSourceField({
  value,
  onChange,
  options,
  disabled,
  readOnly,
  hint,
  placeholder = "בחרו או הקלידו מקור",
  label = "מקור הליד",
}: {
  value: string
  onChange?: (value: string) => void
  options: string[]
  disabled?: boolean
  readOnly?: boolean
  hint?: string
  placeholder?: string
  label?: string
}) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const locked = Boolean(disabled || readOnly)

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.toLowerCase().includes(q))
  }, [options, value])

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onPointer)
    return () => document.removeEventListener("mousedown", onPointer)
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      {label ? (
        <Label className="mb-1.5 block text-sm">{label}</Label>
      ) : null}
      <div className="relative">
        <Input
          value={value}
          disabled={locked}
          readOnly={readOnly}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          onFocus={() => {
            if (!locked) setOpen(true)
          }}
          onChange={(e) => {
            onChange?.(e.target.value)
            if (!locked) setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false)
            if (e.key === "ArrowDown" && !locked) {
              e.preventDefault()
              setOpen(true)
            }
          }}
          className="pe-8"
        />
        {!locked ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label="פתיחת רשימת מקורות"
            className="absolute inset-y-0 end-0 flex w-8 items-center justify-center text-muted-foreground"
            onClick={() => setOpen((v) => !v)}
          >
            <ChevronDown className="size-4" />
          </button>
        ) : null}
      </div>
      {open && !locked ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-border bg-popover p-1 shadow-md"
        >
          <li>
            <button
              type="button"
              role="option"
              aria-selected={!value.trim()}
              className={cn(
                "flex w-full rounded-md px-2 py-1.5 text-start text-sm hover:bg-secondary",
                !value.trim() && "bg-secondary",
              )}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange?.("")
                setOpen(false)
              }}
            >
              ללא
            </button>
          </li>
          {filtered.map((option) => (
            <li key={option}>
              <button
                type="button"
                role="option"
                aria-selected={option === value}
                className={cn(
                  "flex w-full rounded-md px-2 py-1.5 text-start text-sm hover:bg-secondary",
                  option === value && "bg-secondary",
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange?.(option)
                  setOpen(false)
                }}
              >
                {option}
              </button>
            </li>
          ))}
          {value.trim() &&
          !options.some((o) => o === value.trim()) ? (
            <li className="px-2 py-1.5 text-xs text-muted-foreground">
              ערך חדש יישמר ויופיע ברשימה בפעם הבאה
            </li>
          ) : null}
          {!filtered.length && !value.trim() ? (
            <li className="px-2 py-1.5 text-xs text-muted-foreground">
              עדיין אין מקורות שמורים — אפשר להקליד שם חדש
            </li>
          ) : null}
        </ul>
      ) : null}
      {hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}
