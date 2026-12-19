import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Contacts",
  description: "Manage people you lend to, borrow from, or split expenses with.",
}
import { requirePageAuth } from "@/lib/auth-guard"
import { getContactsWithSummaries } from "@/lib/queries/loans"
import { ContactsView } from "@/components/contacts/contacts-view"
import { serializeData } from "@/lib/utils"


async function ContactsPageContent() {
  await requirePageAuth()
  const contacts = await getContactsWithSummaries()

  return <ContactsView contacts={serializeData(contacts)} />
}


export default function ContactsPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ContactsPageContent />
    </Suspense>
  )
}
