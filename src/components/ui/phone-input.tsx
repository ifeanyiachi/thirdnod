import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { DIALING_CODES, countryFlag, findDialCodeForValue } from '@/lib/dialing-codes'

const boxClass =
  'flex h-11 w-full items-center overflow-hidden rounded-lg border-[1.5px] border-border bg-card text-body text-foreground pointer-coarse:text-body-lg focus-within:border-brand focus-within:ring-1 focus-within:ring-brand/20'
const selectClass = 'h-full shrink-0 cursor-pointer bg-transparent pl-3 pr-1 focus:outline-none focus-visible:bg-muted'
const inputClass =
  'h-full min-w-0 flex-1 bg-transparent px-3.5 placeholder:text-muted-foreground focus:outline-none'

export function PhoneWithCountryCode({
  value,
  onChange,
  defaultCountryCode = 'NG',
  placeholder,
  className,
  disabled,
  id,
}: {
  value: string
  onChange: (fullNumber: string) => void
  defaultCountryCode?: string
  placeholder?: string
  className?: string
  disabled?: boolean
  /** The number field's id, for a label. */
  id?: string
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
    <div className={cn(boxClass, disabled && 'opacity-60', className)}>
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
      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
      <input
        id={id}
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
