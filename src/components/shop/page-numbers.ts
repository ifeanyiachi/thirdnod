/** Page buttons to show: first, last and the current page's neighbours, with gaps between. */
export function pageNumbers(page: number, pageCount: number): (number | 'gap')[] {
  const wanted = [1, page - 1, page, page + 1, pageCount].filter((n) => n >= 1 && n <= pageCount)
  const pages = [...new Set(wanted)].sort((a, b) => a - b)
  return pages.flatMap((n, i) => {
    const step = i === 0 ? 1 : n - pages[i - 1]!
    if (step === 2) return [n - 1, n]
    return step > 2 ? ['gap' as const, n] : [n]
  })
}
