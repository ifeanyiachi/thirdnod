/**
 * Design-system ratchet (DESIGN.md, "Enforcement"). Counts off-system class patterns in src/ and
 * fails if any count rises above design-baseline.json. Counts may only go down.
 *   pnpm design:check            # CI
 *   pnpm design:check --update   # after removing violations, lower the baseline
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const baselinePath = join(root, 'design-baseline.json')

const PALETTE =
  'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone'

const RULES: Record<string, { re: RegExp; fix: string; skip?: RegExp }> = {
  'arbitrary-text-size': { re: /\btext-\[(?:\d|clamp\(|calc\()/g, fix: 'use a type role (text-body, text-title, …)' },
  'arbitrary-leading': { re: /\bleading-\[/g, fix: 'line-height comes from the type role' },
  'arbitrary-tracking': { re: /\btracking-\[/g, fix: 'letter-spacing comes from the type role' },
  'leading-override': {
    re: /\bleading-(?:tight|snug|normal|loose|\d+)\b/g,
    fix: 'line-height comes from the type role; only leading-none (single-line) and leading-relaxed (prose) may override it',
  },
  'default-text-size': { re: /\btext-(?:xs|sm|base|lg|xl|[2-9]xl)\b/g, fix: 'use a type role' },
  'font-heading': { re: /\bfont-heading\b/g, fix: 'use a title/headline/display role' },
  'font-hand': { re: /\bfont-hand\b/g, fix: 'Caveat is dropped; use a type role' },
  'banned-weight': { re: /\bfont-(?:thin|extralight|light|extrabold|black)\b/g, fix: 'weights are 400/500/600/700' },
  'hex-class': { re: /-\[#[0-9a-fA-F]{3,8}\]/g, fix: 'use a colour token (bg-brand, text-foreground, …)' },
  'var-class': { re: /-\[(?:color:)?var\(--/g, fix: 'register the variable in tokens.ts and use its utility' },
  'palette-colour': {
    re: new RegExp(`\\b(?:bg|text|border|ring|from|via|to|fill|stroke|divide|outline|decoration|accent|shadow)-(?:${PALETTE})-\\d{2,3}\\b`, 'g'),
    fix: 'use a semantic colour (success, warning, destructive, contributor, …)',
  },
  // Workspace (and what it shares) keeps the old button until it is redesigned.
  'old-button': {
    re: /from ['"]@\/components\/ui\/button['"]/g,
    fix: 'import Button from @/components/ui/app-button',
    skip: /workspace|routes\/(?:milestone-)?card\.\$token/,
  },
}

const files: string[] = []
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.tsx?$/.test(name) && !name.endsWith('.gen.ts') && !name.endsWith('.test.ts')) files.push(p)
  }
}
walk(join(root, 'src'))

const counts: Record<string, number> = {}
const perFile: Record<string, Record<string, number>> = {}
for (const f of files) {
  const src = readFileSync(f, 'utf8')
  const path = relative(root, f).replace(/\\/g, '/')
  for (const [rule, { re, skip }] of Object.entries(RULES)) {
    if (skip?.test(path)) continue
    const n = src.match(re)?.length ?? 0
    if (!n) continue
    counts[rule] = (counts[rule] ?? 0) + n
    ;(perFile[rule] ??= {})[path] = n
  }
}
for (const rule of Object.keys(RULES)) counts[rule] ??= 0

if (process.argv.includes('--update')) {
  const ordered = Object.fromEntries(Object.keys(RULES).map((r) => [r, counts[r]]))
  writeFileSync(baselinePath, JSON.stringify(ordered, null, 2) + '\n')
  console.log('design-baseline.json updated:', counts)
  process.exit(0)
}

const baseline: Record<string, number> = JSON.parse(readFileSync(baselinePath, 'utf8'))
let failed = false
for (const [rule, n] of Object.entries(counts)) {
  const max = baseline[rule] ?? 0
  if (n > max) {
    failed = true
    const top = Object.entries(perFile[rule] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5)
    console.error(`✗ ${rule}: ${n} (baseline ${max}). ${RULES[rule].fix}.`)
    for (const [f, c] of top) console.error(`    ${c}× ${f}`)
  } else if (n < max) {
    console.log(`↓ ${rule}: ${n} (baseline ${max}). Run \`pnpm design:check --update\` to lock it in.`)
  }
}
if (failed) process.exit(1)
console.log('design check passed')
