import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { ObjectId } from "mongodb"
import {
  sharedExpensesCollection,
  sharedSettlementsCollection,
  contactsCollection,
  walletsCollection,
} from "@/lib/db/collections"
import { getPreferences } from "@/lib/queries/preferences"
import { buildSharedExpensesOverviewViewModel } from "@/lib/calculations/shared-expenses"
import { getCurrencyConverter } from "@/lib/currency"
import { serializeData } from "@/lib/utils"
import type { Contact, SharedExpense, SharedSettlement, Wallet } from "@/types"

export async function getSharedExpensesOverview({
  userId,
  userName,
  organizationId,
  contactId,
}: {
  userId: string
  userName: string
  organizationId?: string | null
  contactId?: string
}) {
  "use cache"
  cacheTag(`shared-expenses-${userId}`)
  cacheLife("minutes")

  const scopeFilter = organizationId
    ? { organizationId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const [rawExpenses, rawSettlements, contacts, prefs] = await Promise.all([
    sharedExpensesCollection.find(scopeFilter).sort({ date: -1 }).toArray() as Promise<SharedExpense[]>,
    sharedSettlementsCollection.find(scopeFilter).sort({ settledAt: -1 }).toArray() as Promise<SharedSettlement[]>,
    contactsCollection.find(scopeFilter).toArray() as Promise<Contact[]>,
    getPreferences(userId),
  ])

  const contactMap = new Map<string, Contact>(contacts.map((c) => [c._id.toString(), c]))

  const enrichedExpenses = rawExpenses.map((exp) => ({
    ...exp,
    participants: exp.participants.map((p) => {
      if (p.participantType === "contact" && contactMap.has(p.participantId)) {
        const c = contactMap.get(p.participantId)!
        return {
          ...p,
          name: c.name,
          email: c.email || p.email,
        }
      }
      return p
    }),
  }))

  const filteredExpenses = contactId
    ? enrichedExpenses.filter((e) =>
        e.participants.some((p) => p.participantId === contactId)
      )
    : enrichedExpenses

  const enrichedSettlements = rawSettlements.map((s) => {
    let fromName = s.fromParticipantName
    let toName = s.toParticipantName

    if (!fromName) {
      if (s.fromParticipantId === userId) {
        fromName = userName || "You"
      } else if (s.fromParticipantType === "contact" && contactMap.has(s.fromParticipantId)) {
        fromName = contactMap.get(s.fromParticipantId)!.name
      }
    }

    if (!toName) {
      if (s.toParticipantId === userId) {
        toName = userName || "You"
      } else if (s.toParticipantType === "contact" && contactMap.has(s.toParticipantId)) {
        toName = contactMap.get(s.toParticipantId)!.name
      }
    }

    return {
      ...s,
      fromParticipantName: fromName,
      toParticipantName: toName,
    }
  })

  const filteredSettlements = contactId
    ? enrichedSettlements.filter(
        (s) => s.fromParticipantId === contactId || s.toParticipantId === contactId
      )
    : enrichedSettlements

  const baseCurrency = prefs?.defaultCurrency || "USD"
  const expCurrencies = filteredExpenses.map((e) => e.currency || "USD")
  const settCurrencies = filteredSettlements.map((s) => s.currency || "USD")
  const allCurrencies = Array.from(new Set([...expCurrencies, ...settCurrencies]))
  const convert = await getCurrencyConverter(baseCurrency, allCurrencies)

  const viewModel = buildSharedExpensesOverviewViewModel({
    currentUserId: userId,
    currentUserName: userName,
    expenses: JSON.parse(JSON.stringify(filteredExpenses)),
    settlements: JSON.parse(JSON.stringify(filteredSettlements)),
    baseCurrency,
    convert,
  })

  const serializedContacts = contacts.map((c) => ({
    id: c._id.toString(),
    name: c.name,
    email: c.email,
  }))

  return {
    viewModel,
    contacts: serializedContacts,
    currentUserId: userId,
    currentUserName: userName,
  }
}

export async function getSharedExpenseDetails({
  userId,
  expenseId,
  organizationId,
}: {
  userId: string
  expenseId: string
  organizationId?: string | null
}) {
  "use cache"
  cacheTag(
    `shared-expenses-${userId}`,
    `contacts-${userId}`,
    `wallets-${userId}`
  )
  cacheLife("minutes")

  if (!ObjectId.isValid(expenseId)) {
    return null
  }

  const scopeFilter = organizationId
    ? { organizationId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const expense = (await sharedExpensesCollection.findOne({
    _id: new ObjectId(expenseId),
    ...scopeFilter,
  })) as SharedExpense | null

  if (!expense) {
    return null
  }

  const participantIds = expense.participants.map((p) => p.participantId)

  const [rawSettlements, rawContacts, rawWallets] = await Promise.all([
    sharedSettlementsCollection
      .find({
        ...scopeFilter,
        $or: [
          { expenseId },
          {
            fromParticipantId: { $in: participantIds },
            toParticipantId: { $in: participantIds },
          },
        ],
      })
      .sort({ settledAt: -1 })
      .toArray() as Promise<SharedSettlement[]>,
    contactsCollection.find(scopeFilter).toArray() as Promise<Contact[]>,
    walletsCollection
      .find({ ...scopeFilter, isArchived: false })
      .toArray() as Promise<Wallet[]>,
  ])

  const contacts = rawContacts.map((c) => ({
    id: c._id.toString(),
    name: c.name,
  }))

  const wallets = rawWallets.map((w) => ({
    id: w._id.toString(),
    name: w.name,
    currency: w.currency || "INR",
    balanceCents: w.balance ?? 0,
  }))

  return {
    expense: serializeData(expense),
    settlements: serializeData(rawSettlements),
    contacts,
    wallets,
  }
}
