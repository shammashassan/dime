"use server"

import { requireApprovedUser } from "@/lib/auth-guard"
import { getCollection } from "@/lib/db/collections"
import { updateTag } from "next/cache"
import { UserPreferences } from "@/lib/queries/preferences"

export async function updatePreferences(input: Omit<UserPreferences, "userId">) {
  const session = await requireApprovedUser()
  const prefColl = await getCollection<UserPreferences>("preferences")

  const updateData: {
    defaultCurrency: UserPreferences["defaultCurrency"]
    dateFormat: UserPreferences["dateFormat"]
    defaultWalletId?: string
  } = {
    defaultCurrency: input.defaultCurrency,
    dateFormat: input.dateFormat,
    ...(input.defaultWalletId ? { defaultWalletId: input.defaultWalletId } : {}),
  }

  await prefColl.updateOne(
    { userId: session.user.id },
    { $set: updateData },
    { upsert: true }
  )

  updateTag(`preferences-${session.user.id}`)
  updateTag(`dashboard-${session.user.id}`)
  return { success: true }
}
