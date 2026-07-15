import { useState, useRef } from 'react'
import { Upload, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react'
import { bulkImportMilestoneData } from '@/lib/workspace-milestones.functions'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'

type ParsedRow = {
  email: string
  dateOfBirth?: string
  employmentStartDate?: string
  error?: string
}

type ImportResult = {
  email: string
  status: 'updated' | 'not_found' | 'error'
  error?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parseCsvLine(line: string): string[] {
  const fields: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        current += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      fields.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current.trim())
  return fields
}

function parseCsv(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length === 0) return []

  const firstLine = lines[0].toLowerCase()
  const hasHeader = firstLine.includes('email') || firstLine.includes('birth') || firstLine.includes('start')
  const dataLines = hasHeader ? lines.slice(1) : lines

  return dataLines.map((line) => {
    const fields = parseCsvLine(line)
    const row: ParsedRow = { email: fields[0] ?? '' }
    if (fields[1]) row.dateOfBirth = fields[1]
    if (fields[2]) row.employmentStartDate = fields[2]
    return row
  })
}

function validateRow(row: ParsedRow): string | null {
  if (!row.email || !EMAIL_RE.test(row.email)) return 'Invalid email'
  if (row.dateOfBirth && !DATE_RE.test(row.dateOfBirth)) return 'DOB must be YYYY-MM-DD'
  if (row.employmentStartDate && !DATE_RE.test(row.employmentStartDate)) return 'Start date must be YYYY-MM-DD'
  if (!row.dateOfBirth && !row.employmentStartDate) return 'At least one date required'
  return null
}

export function MilestoneImportModal({
  slug,
  onClose,
  onComplete,
}: {
  slug: string
  onClose: () => void
  onComplete: () => void
}) {
  const [step, setStep] = useState<'upload' | 'preview' | 'result'>('upload')
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [results, setResults] = useState<ImportResult[]>([])
  const [summary, setSummary] = useState<{ total: number; updated: number; notFound: number; errors: number } | null>(null)
  const [importing, setImporting] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  function handleFile(file: File) {
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const parsed = parseCsv(text)
      parsed.forEach((r) => { r.error = validateRow(r) ?? undefined })
      setRows(parsed)
      setStep('preview')
    }
    reader.readAsText(file)
  }

  function handlePaste() {
    if (!pasteText.trim()) return
    const parsed = parseCsv(pasteText)
    parsed.forEach((r) => { r.error = validateRow(r) ?? undefined })
    setRows(parsed)
    setStep('preview')
  }

  async function handleImport() {
    const validRows = rows.filter((r) => !r.error)
    if (validRows.length === 0) return
    setImporting(true)
    try {
      const result = await bulkImportMilestoneData({
        data: {
          slug,
          rows: validRows.map((r) => ({
            email: r.email,
            dateOfBirth: r.dateOfBirth ?? null,
            employmentStartDate: r.employmentStartDate ?? null,
          })),
        },
      })
      setResults(result.results)
      setSummary(result.summary)
      setStep('result')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  const validCount = rows.filter((r) => !r.error).length
  const errorCount = rows.filter((r) => r.error).length

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent onClose={onClose} className="max-w-lg">
        {step === 'upload' && (
          <>
            <div className="mb-4">
              <h3 className="text-base font-semibold text-foreground">Import Milestone Dates</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Upload a CSV with columns: email, date_of_birth, employment_start_date (YYYY-MM-DD)
              </p>
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                const file = e.dataTransfer.files[0]
                if (file) handleFile(file)
              }}
              onClick={() => fileRef.current?.click()}
              className={cn(
                'flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors',
                dragOver ? 'border-brand bg-brand/5' : 'border-border hover:border-muted-foreground/30',
              )}
            >
              <Upload className="size-8 text-muted-foreground/40" />
              <p className="text-sm font-medium text-foreground">
                Drop CSV file here or click to browse
              </p>
              <p className="text-xs text-muted-foreground">
                .csv files only
              </p>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFile(file)
              }}
            />

            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Or paste CSV data</p>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="email,date_of_birth,employment_start_date&#10;john@example.com,1990-06-15,2022-01-10"
                rows={4}
                className="w-full rounded-lg border border-border bg-transparent px-3 py-2 font-mono text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50"
              />
              {pasteText.trim() && (
                <Button
                  variant="brand"
                  size="sm"
                  onClick={handlePaste}
                  className="mt-2"
                >
                  Parse
                </Button>
              )}
            </div>
          </>
        )}

        {step === 'preview' && (
          <>
            <div className="mb-4">
              <h3 className="text-base font-semibold text-foreground">Preview Import</h3>
              <div className="mt-1 flex gap-2">
                <Badge variant="success">{validCount} valid</Badge>
                {errorCount > 0 && <Badge variant="destructive">{errorCount} errors</Badge>}
              </div>
            </div>

            <div className="max-h-60 overflow-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted text-left">
                  <tr>
                    <th className="px-3 py-1.5 font-medium text-muted-foreground">Email</th>
                    <th className="px-3 py-1.5 font-medium text-muted-foreground">DOB</th>
                    <th className="px-3 py-1.5 font-medium text-muted-foreground">Start Date</th>
                    <th className="px-3 py-1.5 font-medium text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row, i) => (
                    <tr key={i} className={row.error ? 'bg-red-50/50' : ''}>
                      <td className="px-3 py-1.5 text-foreground">{row.email}</td>
                      <td className="px-3 py-1.5 text-foreground">{row.dateOfBirth ?? '—'}</td>
                      <td className="px-3 py-1.5 text-foreground">{row.employmentStartDate ?? '—'}</td>
                      <td className="px-3 py-1.5">
                        {row.error ? (
                          <span className="flex items-center gap-1 text-red-600">
                            <AlertCircle className="size-3" />
                            {row.error}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <CheckCircle2 className="size-3" />
                            OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => { setStep('upload'); setRows([]) }}>
                Back
              </Button>
              <Button
                variant="brand"
                onClick={handleImport}
                disabled={importing || validCount === 0}
              >
                {importing ? 'Importing…' : `Import ${validCount} rows`}
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 'result' && summary && (
          <>
            <div className="mb-4 text-center">
              <FileSpreadsheet className="mx-auto size-10 text-brand" />
              <h3 className="mt-2 text-base font-semibold text-foreground">Import Complete</h3>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-border p-3">
                <p className="text-lg font-bold text-emerald-600">{summary.updated}</p>
                <p className="text-[10px] text-muted-foreground">Updated</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-lg font-bold text-amber-600">{summary.notFound}</p>
                <p className="text-[10px] text-muted-foreground">Not Found</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-lg font-bold text-red-600">{summary.errors}</p>
                <p className="text-[10px] text-muted-foreground">Errors</p>
              </div>
            </div>

            {(summary.notFound > 0 || summary.errors > 0) && (
              <div className="mt-3 max-h-32 overflow-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-border">
                    {results
                      .filter((r) => r.status !== 'updated')
                      .map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1 text-foreground">{r.email}</td>
                          <td className="px-3 py-1 text-muted-foreground">
                            {r.status === 'not_found' ? 'Member not found' : r.error ?? 'Error'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            <DialogFooter>
              <Button variant="brand" onClick={onComplete}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
