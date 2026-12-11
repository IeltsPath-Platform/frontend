import { useContext, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, LoaderCircle } from 'lucide-react'
import { ToastContext } from '@/components/toast/toastContext'
import { Button } from '@/components/ui/button'
import { z } from 'zod'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { collectErrors } from '@/lib/validation/useFormErrors'
import { AccessApiError } from '../accessApi'
import type { AccessClient, ActivationResult } from '../accessApi'
import type { ActivationProduct } from '../pricingData'
import { KeyCodeInput } from './KeyCodeInput'
import { formatKey, KEY_LENGTH, keyCharacters } from './keyCode'

const keySchema = z.object({
  key: z.string().min(1, 'Mã kích hoạt không được để trống.').refine((key) => key.length === KEY_LENGTH, `Nhập đủ ${KEY_LENGTH} ký tự của mã.`),
})

interface KeyActivationDialogProps {
  product: ActivationProduct | null
  isLoggedIn: boolean
  client?: AccessClient
  onClose: () => void
  onActivated: (result: ActivationResult) => void
  returnFocus: () => void
}

export function KeyActivationDialog({ product, isLoggedIn, client, onClose, onActivated, returnFocus }: KeyActivationDialogProps) {
  const [characters, setCharacters] = useState('')
  /** What the server says about an attempt is a toast; only the problem with the typed key shows under its box. */
  const toasts = useContext(ToastContext)
  const [keyError, setKeyError] = useState('')
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ActivationResult | null>(null)
  const attempt = useRef<{ key: string; id: string } | null>(null)
  const submitting = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const canActivate = isLoggedIn && !!client

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !client || !isLoggedIn || result) return
    const problem = collectErrors(keySchema, { key: characters }).key
    if (problem) {
      setKeyError(problem)
      inputRef.current?.focus()
      return
    }

    const key = formatKey(characters)
    submitting.current = true
    setPending(true)
    setKeyError('')
    try {
      if (attempt.current?.key !== key) {
        attempt.current = { key, id: crypto.randomUUID() }
      }
      const activated = await client.activateKey(key, attempt.current.id)
      setResult(activated)
      setCharacters('')
      attempt.current = null
      onActivated(activated)
    } catch (cause) {
      toasts?.toast({
        tone: 'error',
        title: cause instanceof AccessApiError
          ? cause.message
          : 'Chưa xác nhận được kết quả kích hoạt. Hãy giữ nguyên mã và thử lại khi kết nối ổn định.',
      })
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  function close() {
    if (submitting.current) return
    setResult(null)
    setKeyError('')
    onClose()
  }

  return (
    <Dialog open={product !== null} onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="max-w-lg" onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus() }}>
        <DialogHeader className="items-center gap-3 px-8 text-center">
          {result ? (
            <span aria-hidden="true" className="grid size-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700"><CheckCircle2 size={28} /></span>
          ) : null}
          <DialogTitle>{result ? 'Kích hoạt thành công' : 'Nhập mã kích hoạt'}</DialogTitle>
          <DialogDescription className={result ? 'sr-only' : undefined}>
            {product?.type === 'PREMIUM'
              ? `${product.name}. Quyền lợi được cấp theo mã bạn nhập.`
              : 'Points được cộng vào ví theo mệnh giá của mã.'}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-5 text-center" role="status">
            {result.productType === 'POINTS' ? (
              <div className="space-y-1">
                <p className="text-3xl font-bold text-primary">+{result.pointsGranted.toLocaleString('vi-VN')} Points</p>
                <p className="text-sm text-muted-foreground">Đã cộng vào ví. Points không hết hạn.</p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-3xl font-bold text-primary">+{result.premiumDaysGranted} ngày Premium</p>
                <p className="text-sm text-muted-foreground">Kèm {result.humanGradingCreditsGranted} lượt chấm giáo viên mỗi ngày.</p>
              </div>
            )}
            <Button type="button" className="min-h-11 w-full" onClick={close}>Hoàn tất</Button>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit} aria-busy={pending}>
            <div className="space-y-2">
              <label htmlFor="activation-key" className="text-sm font-semibold after:ml-1 after:text-destructive after:content-['*']">Mã kích hoạt</label>
              <KeyCodeInput ref={inputRef} id="activation-key" value={characters}
                disabled={!canActivate || pending} invalid={!!keyError}
                describedBy={keyError ? 'activation-key-field-error' : undefined}
                onChange={(raw) => {
                  const next = keyCharacters(raw)
                  setCharacters(next)
                  if (keyError) setKeyError(collectErrors(keySchema, { key: next }).key ?? '')
                }} />
              {keyError ? <p id="activation-key-field-error" role="alert" className="text-sm text-destructive">{keyError}</p> : null}
            </div>

            {!isLoggedIn ? (
              <div className="space-y-3 text-center">
                <p className="text-sm">Đăng nhập tài khoản của bạn để kích hoạt gói hoặc nạp điểm.</p>
                <Button asChild className="min-h-11 w-full"><Link to="/login">Đăng nhập</Link></Button>
              </div>
            ) : !client ? (
              <p role="status" className="text-sm text-muted-foreground">Phiên đăng nhập demo chưa hỗ trợ kích hoạt Key. Mã của bạn chưa được gửi hoặc sử dụng.</p>
            ) : (
              <Button type="submit" disabled={pending} className="min-h-11 w-full">
                {pending ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : null}
                {pending ? 'Đang kích hoạt…' : 'Kích hoạt'}
              </Button>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
