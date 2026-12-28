import { Globe } from "lucide-react"

/** מילא טופס באתר — גם אם כבר היה רשום קודם */
export function WixTag() {
  return (
    <span
      title="מילא טופס דרך האתר"
      className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-indigo-700"
    >
      <Globe className="size-3" aria-hidden />
      WIX
    </span>
  )
}
