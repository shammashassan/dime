import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Categories",
  description: "Customize income and expense categories, subcategories, and color codes.",
}
import { requirePageAuth } from "@/lib/auth-guard"
import { getCategories } from "@/lib/queries/categories"
import { CategoriesView } from "@/components/categories/categories-view"
import { unstable_rethrow } from "next/navigation"

import { Category } from "@/types"
import { serializeData } from "@/lib/utils"



async function CategoriesPageContent() {
  const session = await requirePageAuth()
  const userId = session.user.id

  let categories: Category[] = []

  try {
    categories = await getCategories(userId)
  } catch (error) {
    unstable_rethrow(error)
    console.error("Failed to load categories:", error)
  }

  return <CategoriesView categories={serializeData(categories)} />
}


export default function CategoriesPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <CategoriesPageContent />
    </Suspense>
  )
}
