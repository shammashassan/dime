import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { ObjectId, Filter } from "mongodb"
import { getCollection } from "@/lib/db/collections"
import { Loan, LoanRepayment, Contact, SharedExpense, SharedSettlement, OwedSummaries } from "@/types"
import { getPrivateFinancialScope, buildScopedQuery } from "@/lib/scope"
import { getOrganizationSettings } from "@/lib/queries/organization"
import { getPreferences } from "@/lib/queries/preferences"
import { convertCurrency } from "@/lib/currency"
import { serializeData } from "@/lib/utils"
import { startOfMonth, endOfMonth, isBefore, endOfDay, subDays, format } from "date-fns"

export async function fetchActiveBaseCurrency(userId: string, orgId?: string | null): Promise<string> {
  if (orgId) {
    const orgSettings = await getOrganizationSettings(orgId)
    if (orgSettings?.baseCurrency) {
      return orgSettings.baseCurrency
    }
  }
  const prefs = await getPreferences(userId)
  return prefs.defaultCurrency || "USD"
}

export async function getActiveBaseCurrency(): Promise<string> {
  const scope = await getPrivateFinancialScope()
  return fetchActiveBaseCurrency(scope.userId, scope.organizationId)
}

export async function fetchLoans(userId: string, orgId?: string | null): Promise<Loan[]> {
  "use cache"
  cacheTag(`loans-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const loansColl = await getCollection<Loan>("loans")
  const docs = await loansColl.find(filter).sort({ date: -1 }).toArray()
  return serializeData(docs)
}

export const getLoans = cache(async (): Promise<Loan[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchLoans(scope.userId, scope.organizationId)
})

async function fetchLoanById(
  userId: string,
  id: string,
  orgId?: string | null
): Promise<Loan | null> {
  "use cache"
  cacheTag(`loans-${userId}`)
  cacheLife("minutes")

  try {
    const filter = orgId
      ? { organizationId: orgId }
      : {
          userId,
          $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
        }
    const loansColl = await getCollection<Loan>("loans")
    const doc = await loansColl.findOne({
      _id: new ObjectId(id),
      ...filter,
    })
    return doc ? serializeData(doc) : null
  } catch {
    return null
  }
}

export const getLoanById = cache(async (id: string): Promise<Loan | null> => {
  const scope = await getPrivateFinancialScope()
  return fetchLoanById(scope.userId, id, scope.organizationId)
})

async function fetchLoanRepayments(userId: string, loanId: string): Promise<LoanRepayment[]> {
  "use cache"
  cacheTag(`loans-${userId}`)
  cacheLife("minutes")

  try {
    const repaymentsColl = await getCollection<LoanRepayment>("loan_repayments")
    const docs = await repaymentsColl.find({ loanId }).sort({ date: -1 }).toArray()
    return serializeData(docs)
  } catch {
    return []
  }
}

export const getLoanRepayments = cache(async (loanId: string): Promise<LoanRepayment[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchLoanRepayments(scope.userId, loanId)
})

async function fetchContacts(userId: string, orgId?: string | null): Promise<Contact[]> {
  "use cache"
  cacheTag(`contacts-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const contactsColl = await getCollection<Contact>("contacts")
  const docs = await contactsColl.find(filter).sort({ name: 1 }).toArray()
  return serializeData(docs)
}

export const getContacts = cache(async (): Promise<Contact[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchContacts(scope.userId, scope.organizationId)
})

export type { OwedSummaries }

async function fetchOwedSummaries(
  userId: string,
  baseCurrency: string,
  orgId?: string | null
): Promise<OwedSummaries> {
  "use cache"
  cacheTag(`loans-${userId}`, `dashboard-${userId}`, `preferences-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const loansColl = await getCollection<Loan>("loans")
  const repaymentsColl = await getCollection<LoanRepayment>("loan_repayments")

  const loans = await loansColl.find(filter).toArray()

  let totalLent = 0
  let totalBorrowed = 0
  let dueThisMonth = 0
  let overdue = 0

  const now = new Date()
  const startOfThisMonth = startOfMonth(now)
  const endOfThisMonth = endOfMonth(now)

  for (const loan of loans) {
    if (loan.status === "cancelled" || loan.status === "fully_repaid") {
      continue
    }

    const convertedRemaining = await convertCurrency(loan.remainingAmount, loan.currency, baseCurrency)

    if (loan.type === "lent") {
      totalLent += convertedRemaining
    } else {
      totalBorrowed += convertedRemaining
    }

    // Check if overdue
    const isOverdueStatus = loan.status === "overdue"
    const isDatePassed = loan.dueDate && isBefore(new Date(loan.dueDate), now)

    if (isOverdueStatus || isDatePassed) {
      overdue += convertedRemaining
    }

    // Check if due this month
    if (loan.dueDate) {
      const due = new Date(loan.dueDate)
      if (due >= startOfThisMonth && due <= endOfThisMonth) {
        dueThisMonth += convertedRemaining
      }
    }
  }

  // Calculate repayments in the current month
  const loanIds = loans.map(l => l._id.toString())
  let repaidThisMonth = 0

  if (loanIds.length > 0) {
    const repayments = await repaymentsColl.find({
      loanId: { $in: loanIds },
      date: { $gte: startOfThisMonth, $lte: endOfThisMonth }
    }).toArray()

    for (const rep of repayments) {
      const loan = loans.find(l => l._id.toString() === rep.loanId)
      if (loan) {
        const convertedRep = await convertCurrency(rep.amount, loan.currency, baseCurrency)
        repaidThisMonth += convertedRep
      }
    }
  }

  return {
    totalLent,
    totalBorrowed,
    dueThisMonth,
    overdue,
    repaidThisMonth,
    baseCurrency
  }
}

export const getOwedSummaries = cache(async (): Promise<OwedSummaries> => {
  const [scope, baseCurrency] = await Promise.all([
    getPrivateFinancialScope(),
    getActiveBaseCurrency(),
  ])
  return fetchOwedSummaries(scope.userId, baseCurrency, scope.organizationId)
})

export interface ContactWithSummary extends Omit<Contact, "_id"> {
  _id: string | ObjectId
  loanCount: number
  activeLoanCount: number
  sharedExpenseCount?: number
  totalOwed: number // Net amount (positive means they owe you, negative means you owe them)
  baseCurrency: string
}

async function fetchContactsWithSummaries(
  userId: string,
  baseCurrency: string,
  orgId?: string | null
): Promise<ContactWithSummary[]> {
  "use cache"
  cacheTag(
    `contacts-${userId}`,
    `loans-${userId}`,
    `shared-expenses-${userId}`,
    `dashboard-${userId}`
  )
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const [contactsColl, loansColl, sharedExpensesColl, sharedSettlementsColl] = await Promise.all([
    getCollection<Contact>("contacts"),
    getCollection<Loan>("loans"),
    getCollection<SharedExpense>("shared_expenses"),
    getCollection<SharedSettlement>("shared_settlements"),
  ])

  const [contacts, loans, sharedExpenses, sharedSettlements] = await Promise.all([
    contactsColl.find(scopeFilter).sort({ name: 1 }).toArray(),
    loansColl.find(scopeFilter).toArray(),
    sharedExpensesColl.find(scopeFilter).toArray(),
    sharedSettlementsColl.find(scopeFilter).toArray(),
  ])

  const contactsWithSummary: ContactWithSummary[] = []

  for (const contact of contacts) {
    const contactIdStr = contact._id.toString()
    const contactLoans = loans.filter(
      (l) => l.contactId === contactIdStr || (!l.contactId && l.personName.toLowerCase() === contact.name.toLowerCase())
    )

    const activeLoans = contactLoans.filter((l) => ["active", "partially_repaid", "overdue"].includes(l.status))

    let netOwed = 0

    // 1. Loan debts
    for (const loan of contactLoans) {
      if (loan.status === "cancelled") continue

      const convertedRemaining = await convertCurrency(loan.remainingAmount, loan.currency, baseCurrency)
      if (loan.type === "lent") {
        netOwed += convertedRemaining
      } else {
        netOwed -= convertedRemaining
      }
    }

    // 2. Shared Expenses
    const contactExpenses = sharedExpenses.filter((e) =>
      e.participants.some((p) => p.participantId === contactIdStr)
    )

    for (const expense of contactExpenses) {
      const contactP = expense.participants.find((p) => p.participantId === contactIdStr)
      const userP = expense.participants.find((p) => p.participantType === "user")

      if (!contactP || !userP) continue

      if (expense.paidByParticipantId === userP.participantId) {
        // User paid upfront -> Contact owes user contactP.amountOwed
        const converted = await convertCurrency(contactP.amountOwed, expense.currency, baseCurrency)
        netOwed += converted
      } else if (expense.paidByParticipantId === contactIdStr) {
        // Contact paid upfront -> User owes contact userP.amountOwed
        const converted = await convertCurrency(userP.amountOwed, expense.currency, baseCurrency)
        netOwed -= converted
      }
    }

    // 3. Shared Settlements
    const contactSettlements = sharedSettlements.filter(
      (s) => s.fromParticipantId === contactIdStr || s.toParticipantId === contactIdStr
    )

    for (const s of contactSettlements) {
      const converted = await convertCurrency(s.amount, s.currency, baseCurrency)
      if (s.fromParticipantId === contactIdStr) {
        // Contact paid User -> reduces debt contact owes user
        netOwed -= converted
      } else if (s.toParticipantId === contactIdStr) {
        // User paid Contact -> reduces debt user owes contact
        netOwed += converted
      }
    }

    contactsWithSummary.push({
      ...contact,
      loanCount: contactLoans.length,
      activeLoanCount: activeLoans.length,
      sharedExpenseCount: contactExpenses.length,
      totalOwed: netOwed,
      baseCurrency,
    })
  }

  return serializeData(contactsWithSummary)
}

export const getContactsWithSummaries = cache(async (): Promise<ContactWithSummary[]> => {
  const [scope, baseCurrency] = await Promise.all([
    getPrivateFinancialScope(),
    getActiveBaseCurrency(),
  ])
  return fetchContactsWithSummaries(scope.userId, baseCurrency, scope.organizationId)
})

async function fetchContactById(
  userId: string,
  id: string,
  orgId?: string | null
): Promise<Contact | null> {
  "use cache"
  cacheTag(`contacts-${userId}`)
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const contactsColl = await getCollection<Contact>("contacts")
  const doc = await contactsColl.findOne({ _id: new ObjectId(id), ...scopeFilter })
  return doc ? serializeData(doc) : null
}

export const getContactById = cache(async (id: string): Promise<Contact | null> => {
  const scope = await getPrivateFinancialScope()
  return fetchContactById(scope.userId, id, scope.organizationId)
})

async function fetchLoansByContact(
  userId: string,
  contactId: string,
  contactName: string,
  orgId?: string | null
): Promise<Loan[]> {
  "use cache"
  cacheTag(`loans-${userId}`, `contacts-${userId}`)
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const loansColl = await getCollection<Loan>("loans")

  const contactFilter: Filter<Loan>[] = [{ contactId }]
  if (contactName && contactName.trim()) {
    const escaped = contactName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    contactFilter.push({ personName: { $regex: new RegExp(`^${escaped}$`, "i") } })
  }

  const query = buildScopedQuery(scopeFilter, { $or: contactFilter })
  return serializeData(await loansColl.find(query).sort({ date: -1 }).toArray())
}

export const getLoansByContact = cache(async (contactId: string, contactName: string): Promise<Loan[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchLoansByContact(scope.userId, contactId, contactName, scope.organizationId)
})

async function fetchContactBalanceDailyHistory(
  userId: string,
  contactId: string,
  contactName: string,
  daysCount: number,
  orgId?: string | null
) {
  "use cache"
  cacheTag(`contacts-${userId}`, `loans-${userId}`, `shared-expenses-${userId}`)
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const contactsColl = await getCollection<Contact>("contacts")
  const contact = await contactsColl.findOne(buildScopedQuery(scopeFilter, { _id: new ObjectId(contactId) }))
  if (!contact) return []

  const loansColl = await getCollection<Loan>("loans")
  const contactFilter: Filter<Loan>[] = [{ contactId }]
  if (contactName && contactName.trim()) {
    const escaped = contactName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    contactFilter.push({ personName: { $regex: new RegExp(`^${escaped}$`, "i") } })
  }

  const loansQuery = buildScopedQuery(scopeFilter, {
    $or: contactFilter,
    status: { $ne: "cancelled" }
  })
  const loans = await loansColl.find(loansQuery).toArray()

  const repaymentsColl = await getCollection<LoanRepayment>("loan_repayments")
  const loanIds = loans.map(l => l._id.toString())
  const repayments = loanIds.length > 0
    ? await repaymentsColl.find({ loanId: { $in: loanIds } }).toArray()
    : []

  const sharedExpensesColl = await getCollection<SharedExpense>("shared_expenses")
  const expensesQuery = buildScopedQuery(scopeFilter, { "participants.participantId": contactId })
  const sharedExpenses = await sharedExpensesColl.find(expensesQuery).toArray()

  const sharedSettlementsColl = await getCollection<SharedSettlement>("shared_settlements")
  const settlementsQuery = buildScopedQuery(scopeFilter, {
    $or: [{ fromParticipantId: contactId }, { toParticipantId: contactId }]
  })
  const sharedSettlements = await sharedSettlementsColl.find(settlementsQuery).toArray()

  let currentBalance = 0

  // 1. Loans current remaining
  loans.forEach(loan => {
    if (loan.type === "lent") {
      currentBalance += loan.remainingAmount
    } else {
      currentBalance -= loan.remainingAmount
    }
  })

  // 2. Shared Expenses current remaining
  const contactIdStr = contact._id.toString()
  sharedExpenses.forEach((exp) => {
    const contactP = exp.participants.find((p) => p.participantId === contactIdStr)
    const userP = exp.participants.find((p) => p.participantType === "user")

    if (!contactP || !userP) return

    if (exp.paidByParticipantId === userP.participantId) {
      currentBalance += contactP.amountOwed
    } else if (exp.paidByParticipantId === contactIdStr) {
      currentBalance -= userP.amountOwed
    }
  })

  // 3. Shared Settlements current remaining
  sharedSettlements.forEach((s) => {
    if (s.fromParticipantId === contactIdStr) {
      currentBalance -= s.amount
    } else if (s.toParticipantId === contactIdStr) {
      currentBalance += s.amount
    }
  })

  const days: Date[] = []
  for (let i = 0; i < daysCount; i++) {
    days.push(endOfDay(subDays(new Date(), i)))
  }
  days.sort((a, b) => a.getTime() - b.getTime())

  const events: { date: Date; delta: number }[] = []

  loans.forEach(loan => {
    events.push({
      date: new Date(loan.date),
      delta: loan.type === "lent" ? loan.amount : -loan.amount
    })
  })

  repayments.forEach(rep => {
    const loan = loans.find(l => l._id.toString() === rep.loanId)
    if (!loan) return
    events.push({
      date: new Date(rep.date),
      delta: loan.type === "lent" ? -rep.amount : rep.amount
    })
  })

  sharedExpenses.forEach(exp => {
    const contactP = exp.participants.find((p) => p.participantId === contactIdStr)
    const userP = exp.participants.find((p) => p.participantType === "user")

    if (!contactP || !userP) return

    if (exp.paidByParticipantId === userP.participantId) {
      events.push({
        date: new Date(exp.date),
        delta: contactP.amountOwed,
      })
    } else if (exp.paidByParticipantId === contactIdStr) {
      events.push({
        date: new Date(exp.date),
        delta: -userP.amountOwed,
      })
    }
  })

  sharedSettlements.forEach(s => {
    events.push({
      date: new Date(s.settledAt),
      delta: s.fromParticipantId === contactIdStr ? -s.amount : s.amount,
    })
  })

  events.sort((a, b) => b.date.getTime() - a.date.getTime())

  const recordedBalances: Record<string, number> = {}
  let eventIndex = 0
  const reverseDays = [...days].reverse()

  reverseDays.forEach((dayEnd: Date) => {
    while (eventIndex < events.length && events[eventIndex].date > dayEnd) {
      const event = events[eventIndex]
      currentBalance -= event.delta
      eventIndex++
    }
    recordedBalances[dayEnd.getTime().toString()] = currentBalance
  })

  return days.map((dayEnd) => ({
    date: format(dayEnd, "yyyy-MM-dd"),
    balance: (recordedBalances[dayEnd.getTime().toString()] || 0) / 100,
  }))
}

export const getContactBalanceDailyHistory = cache(async (contactId: string, contactName: string, daysCount: number = 90) => {
  const scope = await getPrivateFinancialScope()
  return fetchContactBalanceDailyHistory(scope.userId, contactId, contactName, daysCount, scope.organizationId)
})
