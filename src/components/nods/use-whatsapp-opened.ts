import { useEffect } from 'react'
import { markWhatsAppOpened } from '@/lib/nod-view.functions'

/**
 * Records that a nod was opened from the link in our WhatsApp message (it carries ?w=1). Runs in
 * the browser, so the preview WhatsApp makes of the link doesn't count as an open.
 */
export function useWhatsAppOpened(kind: 'nodId' | 'groupNodId', id: string | undefined) {
  useEffect(() => {
    if (!id || new URLSearchParams(window.location.search).get('w') !== '1') return
    markWhatsAppOpened({ data: kind === 'nodId' ? { nodId: id } : { groupNodId: id } }).catch(() => {})
  }, [kind, id])
}
