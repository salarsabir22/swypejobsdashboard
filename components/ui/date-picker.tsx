"use client"

import { useEffect, useState } from "react"
import { format, parse } from "date-fns"
import { APP_TIMEZONE_LABEL, toPkLocal } from "@/lib/datetime"
import { Calendar as CalendarIcon, Clock } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type PickerProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  required?: boolean
  ariaInvalid?: boolean
  ariaDescribedBy?: string
  /** Minutes between choices in the time list (30 for advising sessions). */
  minuteStep?: number
  /** Only offer these hours, e.g. the career office's opening hours (24-hour numbers). */
  hours?: number[]
  /** Block whole days, e.g. weekends. Gets a date whose fields are the campus calendar day. */
  isDayDisabled?: (day: Date) => boolean
}

/**
 * "Now" on the campus clock. The returned Date's local fields (getHours, getDate…) are the
 * campus wall time, so calendar maths below never depends on the device's time zone.
 */
function campusNow() {
  return new Date(toPkLocal(new Date()))
}

/** 13 → "1 PM" */
function hourLabel(hour: string) {
  const h = Number(hour)
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`
}

function parseDay(value?: string) {
  if (!value) return undefined
  const d = parse(value.slice(0, 10), "yyyy-MM-dd", new Date())
  return Number.isNaN(d.getTime()) ? undefined : d
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function isOutOfRange(date: Date, min?: string, max?: string) {
  const day = startOfDay(date)
  const minDay = parseDay(min)
  const maxDay = parseDay(max)
  if (minDay && day < startOfDay(minDay)) return true
  if (maxDay && day > startOfDay(maxDay)) return true
  return false
}

const triggerClass =
  "h-[38px] w-full min-w-0 justify-start rounded-[10px] border-input bg-white px-3 text-left font-normal text-foreground shadow-none hover:bg-white hover:text-foreground"

export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = "Pick a date",
  disabled,
  className,
}: PickerProps) {
  const [open, setOpen] = useState(false)
  const selected = parseDay(value)

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(triggerClass, !selected && "text-muted-foreground", className)}
        >
          <CalendarIcon className="size-4 shrink-0" strokeWidth={1.75} />
          {selected ? format(selected, "PPP") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto min-w-[280px] p-0"
        align="start"
        // Escape closes the picker only, never the form or dialog around it.
        onEscapeKeyDown={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
        }}
      >
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? (min ? parseDay(min) ?? campusNow() : campusNow())}
          onSelect={(date) => {
            if (!date) return
            onChange(format(date, "yyyy-MM-dd"))
            setOpen(false)
          }}
          disabled={(date) => isOutOfRange(date, min, max)}
        />
      </PopoverContent>
    </Popover>
  )
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"))

function parseDateTime(value: string) {
  if (!value) return undefined
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d
}

/** Round up to the next choice in the minute list, so "now" never offers 4:52. */
function ceilToStep(date: Date, step: number) {
  const result = new Date(date)
  if (result.getSeconds() || result.getMilliseconds()) result.setMinutes(result.getMinutes() + 1)
  result.setSeconds(0, 0)
  const extra = result.getMinutes() % step
  if (extra) result.setMinutes(result.getMinutes() + step - extra)
  return result
}

function isSameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function DateTimePicker({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = "Pick date and time",
  disabled,
  className,
  required,
  ariaInvalid,
  ariaDescribedBy,
  minuteStep = 5,
  hours,
  isDayDisabled,
}: PickerProps) {
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(campusNow)
  useEffect(() => {
    if (!open || !min) return
    const updateNow = () => setNow(campusNow())
    updateNow()
    const interval = window.setInterval(updateNow, 30_000)
    return () => window.clearInterval(interval)
  }, [open, min])

  const selected = parseDateTime(value)
  const providedMin = parseDateTime(min || "")
  const currentTime = now
  const minDateTime = min
    ? ceilToStep(providedMin && providedMin > currentTime ? providedMin : currentTime, minuteStep)
    : undefined
  const minDateValue = minDateTime ? format(minDateTime, "yyyy-MM-dd'T'HH:mm") : min
  const validSelected = selected && (!minDateTime || selected >= minDateTime) ? selected : undefined
  const dateForTime = validSelected ?? currentTime
  const selectedOnMinDay = Boolean(minDateTime && isSameLocalDay(dateForTime, minDateTime))
  const allowedHours = hours?.length ? HOURS.filter((item) => hours.includes(Number(item))) : HOURS
  const minimumHour = selectedOnMinDay ? minDateTime?.getHours() : undefined
  const hourOptions = allowedHours.filter((item) => minimumHour === undefined || Number(item) >= minimumHour)
  const hour = validSelected
    ? String(validSelected.getHours()).padStart(2, "0")
    : hourOptions.includes("09") || !hourOptions.length
      ? "09"
      : hourOptions[0]
  const minimumMinute = selectedOnMinDay && Number(hour) === minimumHour ? minDateTime?.getMinutes() : undefined
  const minute = validSelected
    ? String(validSelected.getMinutes()).padStart(2, "0")
    : minimumMinute !== undefined
      ? String(minimumMinute).padStart(2, "0")
      : "00"
  const minuteOptions = [
    ...new Set([...Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => String(i * minuteStep).padStart(2, "0")), minute]),
  ]
    .filter((item) => minimumMinute === undefined || Number(item) >= minimumMinute)
    .sort((a, b) => Number(a) - Number(b))

  /** Time picked before a day: use the first day that isn't blocked. */
  const dayWithoutSelection = () => {
    const day = new Date(minDateTime ?? campusNow())
    for (let i = 0; i < 14 && isDayDisabled?.(day); i++) day.setDate(day.getDate() + 1)
    return day
  }

  const apply = (date: Date, nextHour: string, nextMinute: string) => {
    const next = new Date(date)
    let hours = Number(nextHour)
    let minutes = Number(nextMinute)
    if (
      minDateTime &&
      isSameLocalDay(date, minDateTime) &&
      (hours < minDateTime.getHours() ||
        (hours === minDateTime.getHours() && minutes < minDateTime.getMinutes()))
    ) {
      hours = minDateTime.getHours()
      minutes = minDateTime.getMinutes()
    }
    next.setHours(hours, minutes, 0, 0)
    onChange(format(next, "yyyy-MM-dd'T'HH:mm"))
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={ariaInvalid || undefined}
          aria-describedby={ariaDescribedBy}
          className={cn(triggerClass, !validSelected && "text-muted-foreground", className)}
        >
          <CalendarIcon className="size-4 shrink-0" strokeWidth={1.75} />
          {validSelected ? format(validSelected, "PPP p") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto min-w-[280px] p-0"
        align="start"
        // Escape closes the picker only, never the form or dialog around it.
        onEscapeKeyDown={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
        }}
      >
        <Calendar
          mode="single"
          selected={validSelected}
          defaultMonth={validSelected ?? (minDateTime ?? (min ? parseDay(min) : undefined)) ?? new Date()}
          onSelect={(date) => {
            if (!date) return
            apply(date, hour, minute)
          }}
          disabled={(date) => isOutOfRange(date, minDateValue, max) || Boolean(isDayDisabled?.(date))}
        />
        <div className="flex items-center gap-2 border-t border-border p-3">
          <Clock className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <Select
            value={hour}
            onValueChange={(nextHour) => {
              apply(validSelected ?? dayWithoutSelection(), nextHour, minute)
            }}
          >
            <SelectTrigger aria-label="Hour" className="h-10 rounded-[10px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(hourOptions.includes(hour) ? hourOptions : [hour, ...hourOptions]).map((item) => (
                <SelectItem key={item} value={item}>
                  {hourLabel(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">:</span>
          <Select
            value={minute}
            onValueChange={(nextMinute) => {
              apply(validSelected ?? dayWithoutSelection(), hour, nextMinute)
            }}
          >
            <SelectTrigger aria-label="Minute" className="h-10 rounded-[10px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {minuteOptions.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {/* DEV-54: a clear way to finish after picking the day and time. */}
        <div className="flex items-center justify-between gap-3 px-3 pb-3">
          <p className="text-xs text-muted-foreground">Times are in {APP_TIMEZONE_LABEL}.</p>
          <Button type="button" size="sm" className="h-9 rounded-full px-4" onClick={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
