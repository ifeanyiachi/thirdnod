import * as React from 'react'

// Shared behavior for the hand-rolled Dialog and Sheet overlays.

// Reference-counted body scroll lock: stacked overlays (e.g. a Dialog opened from
// inside a Sheet) only unlock scrolling when the LAST one closes. Compensates for
// the scrollbar width so the page doesn't shift when the lock engages.
let lockCount = 0

export function useScrollLock(active: boolean) {
  React.useEffect(() => {
    if (!active) return
    lockCount++
    if (lockCount === 1) {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
      document.body.style.overflow = 'hidden'
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`
      }
    }
    return () => {
      lockCount--
      if (lockCount === 0) {
        document.body.style.overflow = ''
        document.body.style.paddingRight = ''
      }
    }
  }, [active])
}

// Makes everything outside the overlay inert while it is open, so screen-reader
// browse mode and the virtual cursor cannot escape into the background —
// aria-modal alone doesn't enforce this. The overlays render inline (not in a
// portal), so we walk up the ancestor chain and inert the siblings at each level,
// leaving the chain to the overlay itself interactive. Only attributes we added
// are removed on cleanup, which keeps stacked overlays correct.
export function useInertBackground(
  overlayRef: React.RefObject<HTMLElement | null>,
  active: boolean,
) {
  React.useEffect(() => {
    if (!active) return
    const overlay = overlayRef.current
    if (!overlay) return

    const touched: Element[] = []
    let node: HTMLElement = overlay
    while (node !== document.body && node.parentElement) {
      const parent = node.parentElement
      for (const sibling of Array.from(parent.children)) {
        if (
          sibling !== node &&
          sibling.tagName !== 'SCRIPT' &&
          sibling.tagName !== 'STYLE' &&
          !sibling.hasAttribute('inert')
        ) {
          sibling.setAttribute('inert', '')
          touched.push(sibling)
        }
      }
      node = parent
    }

    return () => {
      for (const el of touched) el.removeAttribute('inert')
    }
  }, [active, overlayRef])
}
