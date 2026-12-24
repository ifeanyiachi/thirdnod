import { useLayoutEffect, type RefObject } from 'react'

/**
 * Keeps what was typed into a server-rendered field before the page became interactive.
 * React leaves that text in place at first, then resets the field to its own value on the
 * next render, so it is handed to `onTyped` before that happens.
 */
export function useEarlyTyping(
  ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  value: string,
  onTyped: (typed: string) => void,
) {
  useLayoutEffect(() => {
    const typed = ref.current?.value
    if (typed && typed !== value) onTyped(typed)
  }, [])
}
