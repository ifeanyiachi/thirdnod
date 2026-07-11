import { useEffect } from 'react'
import type { AppFont } from '@/components/nods/nod-editor.types'

export function useLoadFonts(fonts: AppFont[]) {
  useEffect(() => {
    fonts.forEach((f) => {
      const id = `font-${f.id}`
      if (document.getElementById(id)) return

      if (f.fileUrl.startsWith('google:')) {
        const family = f.fileUrl.slice('google:'.length)
        const link = document.createElement('link')
        link.id = id
        link.rel = 'stylesheet'
        link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@300;400;500;600;700&display=swap`
        document.head.appendChild(link)
      } else {
        const style = document.createElement('style')
        style.id = id
        style.textContent = `@font-face { font-family: '${f.familyName}'; src: url('${f.fileUrl}'); font-display: swap; }`
        document.head.appendChild(style)
      }
    })
  }, [fonts])
}
