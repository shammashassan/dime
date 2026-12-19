export { cn } from "cn";

export function formatCurrency(amountInCents: number, currency: string = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amountInCents / 100)
}

export function formatDate(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(d)
}

export function calculateNextDueDate(current: Date, frequency: string): Date {
  const d = new Date(current)
  switch (frequency) {
    case "daily":
      d.setDate(d.getDate() + 1)
      break
    case "weekly":
      d.setDate(d.getDate() + 7)
      break
    case "biweekly":
      d.setDate(d.getDate() + 14)
      break
    case "monthly":
      d.setMonth(d.getMonth() + 1)
      break
    case "quarterly":
      d.setMonth(d.getMonth() + 3)
      break
    case "yearly":
      d.setFullYear(d.getFullYear() + 1)
      break
  }
  return d
}

export function serializeData<T>(data: T): T {
  if (data === undefined) return undefined as unknown as T
  return JSON.parse(JSON.stringify(data))
}

export function getErrorMessage(error: unknown, fallback = "An unexpected error occurred"): string {
  if (error instanceof Error) return error.message
  if (typeof error === "string") return error
  if (error && typeof error === "object" && "message" in error && typeof (error as Record<string, unknown>).message === "string") {
    return (error as Record<string, unknown>).message as string
  }
  return fallback
}

export {
  formatDenomination,
  formatDenominatedCurrency,
  getCurrencySymbol,
  isLakhCroreCurrency,
  type DenominationOptions,
} from "./calculations/denomination"

