import { useState, useRef } from 'react'
import { Upload, CheckCircle2, AlertCircle, FileSpreadsheet, Download } from 'lucide-react'
import { bulkImportMembers } from '@/lib/workspace-import.functions'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'

type ParsedRow = {
  email: string
  name?: string
  role?: string
  department?: string
  jobTitle?: string
  managerEmail?: string
  dateOfBirth?: string
  employmentStartDate?: string
  error?: string
}

type ImportResult = {
  email: string
  status: 'added' | 'updated' | 'invited' | 'provisioned' | 'skipped' | 'error'
  message?: string
}

const VALID_ROLES = ['workspace_admin', 'manager', 'member']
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
  const hasHeader = firstLine.includes('email') || firstLine.includes('name')
  const dataLines = hasHeader ? lines.slice(1) : lines

  return dataLines.map((line) => {
    const fields = parseCsvLine(line)
    const row: ParsedRow = { email: fields[0] ?? '' }
    if (fields[1]) row.name = fields[1]
    if (fields[2]) row.role = fields[2].toLowerCase()
    if (fields[3]) row.department = fields[3]
    if (fields[4]) row.jobTitle = fields[4]
    if (fields[5]) row.managerEmail = fields[5]
    if (fields[6]) row.dateOfBirth = fields[6]
    if (fields[7]) row.employmentStartDate = fields[7]
    return row
  })
}

function validateRow(row: ParsedRow): string | null {
  if (!row.email || !EMAIL_RE.test(row.email)) return 'Invalid email'
  if (row.role && !VALID_ROLES.includes(row.role))
    return `Invalid role "${row.role}"`
  if (row.dateOfBirth && !DATE_RE.test(row.dateOfBirth))
    return 'DOB must be YYYY-MM-DD'
  if (row.employmentStartDate && !DATE_RE.test(row.employmentStartDate))
    return 'Start date must be YYYY-MM-DD'
  if (row.managerEmail && !EMAIL_RE.test(row.managerEmail))
    return 'Invalid manager email'
  return null
}

export function CsvImportModal({
  slug,
  onClose,
  onComplete,
}: {
  slug: string
  onClose: () => void
  onComplete: () => void
}) {
  const [step, setStep] = useState<'upload' | 'preview' | 'result'>('upload')
  const [mode, setMode] = useState<'invite' | 'provision'>('invite')
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [results, setResults] = useState<ImportResult[]>([])
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [importing, setImporting] = useState(false)
  const [pasteValue, setPasteValue] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  function handleFile(file: File) {
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const parsed = parseCsv(text)
      const validated = parsed.map((r) => {
        const err = validateRow(r)
        return err ? { ...r, error: err } : r
      })
      setRows(validated)
      setStep('preview')
    }
    reader.readAsText(file)
  }

  function handlePaste() {
    if (!pasteValue.trim()) return
    const parsed = parseCsv(pasteValue)
    const validated = parsed.map((r) => {
      const err = validateRow(r)
      return err ? { ...r, error: err } : r
    })
    setRows(validated)
    setStep('preview')
  }

  async function handleImport() {
    const validRows = rows.filter((r) => !r.error)
    if (validRows.length === 0) return
    setImporting(true)
    try {
      const res = await bulkImportMembers({
        data: {
          slug,
          mode,
          rows: validRows.map((r) => ({
            email: r.email,
            name: r.name,
            role: r.role as 'workspace_admin' | 'manager' | 'member' | undefined,
            department: r.department,
            jobTitle: r.jobTitle,
            managerEmail: r.managerEmail,
            dateOfBirth: r.dateOfBirth,
            employmentStartDate: r.employmentStartDate,
          })),
        },
      })
      setResults(res.results)
      setSummary(res.summary)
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
    <Dialog open={true} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="flex max-h-[85vh] w-full max-w-2xl flex-col p-0" onClose={onClose}>
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-muted-foreground" />
            <h2 className="text-title-sm font-bold text-foreground">
              {step === 'upload' && 'Import Members'}
              {step === 'preview' && 'Preview Import'}
              {step === 'result' && 'Import Results'}
            </h2>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {step === 'upload' && (
            <div className="space-y-4">
              <div className="flex gap-1 rounded-lg bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setMode('invite')}
                  className={cn(
                    'flex-1 rounded-md px-3 py-1.5 text-caption font-medium transition-colors',
                    mode === 'invite'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Invite
                </button>
                <button
                  type="button"
                  onClick={() => setMode('provision')}
                  className={cn(
                    'flex-1 rounded-md px-3 py-1.5 text-caption font-medium transition-colors',
                    mode === 'provision'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Add accounts
                </button>
              </div>

              <p className="text-body text-muted-foreground">
                {mode === 'invite'
                  ? 'Upload a CSV file or paste CSV data. New users will receive an invitation email.'
                  : 'Upload a CSV file or paste CSV data. Accounts will be created and users will receive a setup email to set their password.'}
                {' '}Columns:{' '}
                <span className="font-medium text-foreground">
                  email, name, role, department, jobTitle, managerEmail, dateOfBirth, employmentStartDate
                </span>
              </p>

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

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-10 text-body text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground"
                >
                  <Upload className="size-5" />
                  Choose CSV file
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const header = 'email,name,role,department,jobTitle,managerEmail,dateOfBirth,employmentStartDate'
                    const example = 'jane@example.com,Jane Doe,member,Engineering,Software Engineer,manager@example.com,1990-06-15,2023-01-10'
                    const blob = new Blob([header + '\n' + example + '\n'], { type: 'text/csv' })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = 'thirdnod-import-template.csv'
                    a.click()
                    URL.revokeObjectURL(url)
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-border px-4 text-caption text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground"
                >
                  <Download className="size-4" />
                  Template
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-caption text-muted-foreground">or paste CSV</span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <Textarea
                value={pasteValue}
                onChange={(e) => setPasteValue(e.target.value)}
                placeholder="email,name,role,department,jobTitle,managerEmail,dateOfBirth,employmentStartDate"
                rows={6}
                className="p-3 font-mono text-caption"
              />

              <button
                type="button"
                onClick={handlePaste}
                disabled={!pasteValue.trim()}
                className="rounded-lg bg-foreground px-4 py-2 text-body font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Parse
              </button>
            </div>
          )}

          {step === 'preview' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 text-body">
                <span className="text-foreground">
                  <span className="font-semibold">{validCount}</span> valid
                </span>
                {errorCount > 0 && (
                  <span className="text-destructive-strong">
                    <span className="font-semibold">{errorCount}</span> with errors
                  </span>
                )}
              </div>

              <div className="max-h-80 overflow-auto rounded-lg border border-border">
                <table className="w-full text-left text-caption">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                    <tr className="text-muted-foreground">
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2">Department</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr
                        key={i}
                        className={cn(
                          'border-t border-border',
                          row.error && 'bg-destructive-soft',
                        )}
                      >
                        <td className="px-3 py-2">
                          {row.error ? (
                            <span className="flex items-center gap-1 text-destructive-strong" title={row.error}>
                              <AlertCircle className="size-3.5" />
                            </span>
                          ) : (
                            <CheckCircle2 className="size-3.5 text-success-strong" />
                          )}
                        </td>
                        <td className="px-3 py-2 font-medium text-foreground">
                          {row.email}
                          {row.error && (
                            <p className="font-normal text-destructive-strong">{row.error}</p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {row.name ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {row.role ?? 'member'}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {row.department ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 'result' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 text-body">
                {summary.added > 0 && (
                  <Badge variant="success" shape="pill">
                    {summary.added} added
                  </Badge>
                )}
                {summary.updated > 0 && (
                  <Badge variant="info" shape="pill">
                    {summary.updated} updated
                  </Badge>
                )}
                {summary.invited > 0 && (
                  <Badge variant="warning" shape="pill">
                    {summary.invited} invited
                  </Badge>
                )}
                {summary.provisioned > 0 && (
                  <Badge variant="contributor" shape="pill">
                    {summary.provisioned} provisioned
                  </Badge>
                )}
                {summary.skipped > 0 && (
                  <Badge variant="secondary" shape="pill">
                    {summary.skipped} skipped
                  </Badge>
                )}
                {summary.errors > 0 && (
                  <Badge variant="destructive" shape="pill">
                    {summary.errors} errors
                  </Badge>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border border-border">
                <table className="w-full text-left text-caption">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                    <tr className="text-muted-foreground">
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Nod</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className="px-3 py-2 font-medium text-foreground">
                          {r.email}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={
                              r.status === 'added' ? 'success' :
                              r.status === 'updated' ? 'info' :
                              r.status === 'invited' ? 'warning' :
                              r.status === 'provisioned' ? 'contributor' :
                              r.status === 'error' ? 'destructive' : 'secondary'
                            }
                            shape="pill"
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {r.message ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-border px-6 py-3">
          {step === 'preview' && (
            <button
              type="button"
              onClick={() => { setStep('upload'); setRows([]) }}
              className="text-caption text-muted-foreground hover:text-foreground"
            >
              Back
            </button>
          )}
          {step !== 'preview' && <div />}

          <div className="flex gap-2">
            {step === 'result' ? (
              <button
                type="button"
                onClick={() => { onComplete(); onClose() }}
                className="rounded-lg bg-foreground px-4 py-2 text-body font-medium text-background transition-opacity hover:opacity-90"
              >
                Done
              </button>
            ) : step === 'preview' ? (
              <button
                type="button"
                onClick={handleImport}
                disabled={importing || validCount === 0}
                className="rounded-lg bg-brand px-4 py-2 text-body font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {importing ? 'Importing…' : `Import ${validCount} members`}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-border px-4 py-2 text-body font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
