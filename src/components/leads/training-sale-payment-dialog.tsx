"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ReceiptExpensePreview } from "@/components/leads/receipt-expense-preview"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { recordTrainingSalePayment } from "@/lib/actions"
import { PAYMENT_METHODS } from "@/lib/payment"
import { useApp } from "@/lib/store"
import type { TrainingSale } from "@/lib/types"

/** השדות שחלון התשלום צריך — מההדרכה או משורה בהיסטוריית התשלומים */
export type PayableSale = Pick<
  TrainingSale,
  | "id"
  | "itemName"
  | "quantity"
  | "unitSellingPrice"
  | "paymentMethod"
  | "receiptIssued"
>

/** רישום תשלום על מוצר — משמש גם בהדרכה וגם בהיסטוריית התשלומים */
export function TrainingSalePaymentDialog({
  leadId,
  sale,
  onClose,
  onSaved,
}: {
  /** ריק במכירה שלא שייכת להדרכה */
  leadId: string
  /** null = סגור */
  sale: PayableSale | null
  onClose: () => void
  onSaved?: () => void
}) {
  const { refresh } = useApp()
  const [method, setMethod] = useState("bit")
  const [receipt, setReceipt] = useState(false)
  const [amount, setAmount] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!sale) return
    setMethod(sale.paymentMethod || "bit")
    setReceipt(Boolean(sale.receiptIssued))
    setAmount(String(sale.unitSellingPrice * sale.quantity))
  }, [sale])

  const save = async () => {
    if (!sale) return
    if (!method) {
      toast.error("יש לבחור איך שולם")
      return
    }
    setSaving(true)
    const totalRaw = Number(amount)
    const unitFromTotal =
      Number.isFinite(totalRaw) && totalRaw >= 0 && sale.quantity > 0
        ? totalRaw / sale.quantity
        : undefined
    const res = await recordTrainingSalePayment(sale.id, leadId, {
      paymentMethod: method,
      receiptIssued: receipt,
      unitSellingPrice: unitFromTotal,
    })
    setSaving(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success("תשלום על הציוד נרשם")
    onClose()
    refresh()
    onSaved?.()
  }

  return (
    <Dialog
      open={Boolean(sale)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader className="text-right">
          <DialogTitle>רישום תשלום על ציוד</DialogTitle>
          {sale ? (
            <p className="text-xs text-muted-foreground">
              {sale.itemName || "פריט"} · כמות {sale.quantity}
            </p>
          ) : null}
        </DialogHeader>
        {sale ? (
          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block text-sm">סכום שנגבה (₪)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                dir="ltr"
                className="h-11"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-sm">אופן תשלום</Label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={receipt}
                onCheckedChange={(v) => setReceipt(Boolean(v))}
              />
              הופקה קבלה
            </label>
            <ReceiptExpensePreview visible={receipt} paymentAmount={amount} />
            <DialogFooter className="flex-row gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={onClose}
              >
                ביטול
              </Button>
              <Button
                type="button"
                className="flex-1"
                disabled={saving}
                onClick={() => void save()}
              >
                {saving ? "שומר…" : "שמירת תשלום"}
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
