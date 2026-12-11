import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { DIALING_CODES, countryFlag, findDialCodeForValue } from '@/lib/dialing-codes'

const selectClass =
  'rounded-l-lg border border-r-0 border-border bg-transparent px-2 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-border'
const inputClass =
  'w-full rounded-r-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export function PhoneWithCountryCode({
  value,
  onChange,
  defaultCountryCode = 'NG',
  placeholder,
  className,
  disabled,
}: {
  value: string
  onChange: (fullNumber: string) => void
  defaultCountryCode?: string
  placeholder?: string
  className?: string
  disabled?: boolean
}) {
  const defaultDial =
    DIALING_CODES.find((c) => c.code === defaultCountryCode)?.dial ??
    DIALING_CODES[0].dial

  const [dialCode, setDialCode] = useState(() => {
    return findDialCodeForValue(value) ?? defaultDial
  })

  const [localNumber, setLocalNumber] = useState(() => {
    const matched = findDialCodeForValue(value)
    if (matched) return value.slice(matched.length).trimStart()
    if (value.startsWith('+')) return value
    return value
  })

  useEffect(() => {
    if (!value) {
      setLocalNumber('')
      return
    }
    const matched = findDialCodeForValue(value)
    if (matched) {
      setDialCode(matched)
      setLocalNumber(value.slice(matched.length).trimStart())
    } else if (!value.startsWith('+')) {
      setLocalNumber(value)
    }
  }, [value])

  function handleDialChange(newDial: string) {
    setDialCode(newDial)
    const full = localNumber ? `${newDial} ${localNumber}` : ''
    onChange(full)
  }

  function handleNumberChange(num: string) {
    setLocalNumber(num)
    const full = num ? `${dialCode} ${num}` : ''
    onChange(full)
  }

  return (
    <div className={cn('flex', className)}>
      <select
        value={dialCode}
        onChange={(e) => handleDialChange(e.target.value)}
        disabled={disabled}
        aria-label="Country dialing code"
        className={selectClass}
      >
        {DIALING_CODES.map((c) => (
          <option key={c.code} value={c.dial}>
            {countryFlag(c.code)} {c.dial}
          </option>
        ))}
      </select>
      <input
        type="tel"
        value={localNumber}
        onChange={(e) => handleNumberChange(e.target.value)}
        disabled={disabled}
        maxLength={20}
        placeholder={placeholder ?? '800 000 0000'}
        className={inputClass}
      />
    </div>
  )
}
