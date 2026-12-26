import { useEffect, useRef, useState } from 'react'

const SAVE_DELAY = 700

/**
 * Runs saves one after another, so a slow earlier one can't overwrite a later
 * one, and reports how they went. `later` waits for a pause in typing.
 */
export function useAutosave() {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const pending = useRef(0)
  const waiting = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; fn: () => Promise<unknown> }>())

  const save = (fn: () => Promise<unknown>): Promise<boolean> => {
    pending.current++
    setStatus('saving')
    setError(null)
    const result = queue.current.then(fn).then(
      () => true,
      (err) => {
        setError(err instanceof Error ? err.message : 'That didn’t save. Please try again.')
        return false
      },
    )
    queue.current = result
    return result.then((ok) => {
      if (--pending.current === 0) setStatus(ok ? 'saved' : 'idle')
      return ok
    })
  }

  const cancel = (key: string) => {
    clearTimeout(waiting.current.get(key)?.timer)
    waiting.current.delete(key)
  }
  const later = (key: string, fn: () => Promise<unknown>) => {
    cancel(key)
    const timer = setTimeout(() => {
      waiting.current.delete(key)
      void save(fn)
    }, SAVE_DELAY)
    waiting.current.set(key, { timer, fn })
  }

  /** Saves anything still waiting, and says whether everything outstanding went through. */
  const flush = async (): Promise<boolean> => {
    const running = pending.current > 0 ? queue.current : true
    const waited = [...waiting.current].map(([key, { fn }]) => {
      cancel(key)
      return save(fn)
    })
    return (await Promise.all([running, ...waited])).every((ok) => ok !== false)
  }

  // Leaving the page mid-pause still saves.
  useEffect(
    () => () => {
      for (const { timer, fn } of waiting.current.values()) {
        clearTimeout(timer)
        void queue.current.then(fn).catch(() => {})
      }
    },
    [],
  )

  return { status, error, save, later, cancel, flush }
}
