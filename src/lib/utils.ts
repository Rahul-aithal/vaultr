import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/** Format a date for <input type="datetime-local">, in the browser's timezone. */
export function toLocalInputValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
