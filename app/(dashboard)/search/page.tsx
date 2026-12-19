import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getPrivateFinancialScope } from "@/lib/scope"
import { searchEntities } from "@/lib/queries/search"
import { getSavedSearches } from "@/lib/queries/saved-searches"
import { SearchResultsView } from "@/components/search/search-results-view"
import SearchLoading from "./loading"
import { serializeData } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Search Hub",
  description: "Search across transactions, accounts, budgets, goals, recurring platforms, and holdings.",
}

interface SearchPageProps {
  searchParams: Promise<{
    q?: string
    entity?: string
  }>
}

async function SearchPageContent({ searchParams }: SearchPageProps) {
  const [session, scope, params] = await Promise.all([
    requirePageAuth(),
    getPrivateFinancialScope(),
    searchParams,
  ])
  const userId = session.user.id
  const rawQuery = params.q || ""

  const [results, savedSearches] = await Promise.all([
    searchEntities(userId, rawQuery, { limitPerEntity: 20 }),
    getSavedSearches(userId, scope.organizationId),
  ])

  return (
    <SearchResultsView
      initialQuery={rawQuery}
      initialResults={serializeData(results)}
      initialSavedSearches={serializeData(savedSearches)}
    />
  )
}

export default function SearchPage({ searchParams }: SearchPageProps) {
  return (
    <Suspense fallback={<SearchLoading />}>
      <SearchPageContent searchParams={searchParams} />
    </Suspense>
  )
}
