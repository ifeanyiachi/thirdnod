import { useState } from 'react'
import { setGiftPassword } from '@/lib/gift-link.functions'
import { Button } from '@/components/ui/app-button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormControl, FormDescription, FormError, FormField, FormLabel } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'

const MIN_LENGTH = 4

/** Add, change or remove the password on a gift that hasn't been claimed. */
export function GiftPasswordDialog({
  giftLinkId,
  hasPassword,
  onClose,
  onSaved,
}: {
  giftLinkId: string
  hasPassword: boolean
  onClose: () => void
  onSaved: (hasPassword: boolean) => void
}) {
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (next: string | null) => {
    if (saving) return
    if (next !== null && next.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`)
    setSaving(true)
    setError(null)
    try {
      const result = await setGiftPassword({ data: { giftLinkId, password: next } })
      onSaved(result.hasPassword)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The password wasn’t saved. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save(password.trim())
          }}
        >
          <DialogHeader>
            <DialogTitle>{hasPassword ? 'Change gift password' : 'Add a gift password'}</DialogTitle>
            <DialogDescription>They’ll need this to open the gift. Send it separately from the link.</DialogDescription>
          </DialogHeader>

          <FormField invalid={!!error} className="mt-4">
            <FormLabel>{hasPassword ? 'New password' : 'Password'}</FormLabel>
            {/* Shown as typed: the sender has to pass it on. */}
            <FormControl
              render={<Input size="lg" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={100} />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <FormDescription>We can’t show it again, but you can change it.</FormDescription>
            {error && <FormError role="alert">{error}</FormError>}
          </FormField>

          <DialogFooter className="flex-wrap">
            {hasPassword && (
              <Button variant="ghost" className="mr-auto" disabled={saving} onClick={() => void save(null)}>
                Remove password
              </Button>
            )}
            <Button variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving || !password.trim()}>
              {saving ? 'Saving…' : 'Save password'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
