import { Suspense } from "react"
import { requirePageAdmin } from "@/lib/auth-guard"

async function AdminGuard() {
  await requirePageAdmin()
  return null
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <Suspense fallback={null}>
        <AdminGuard />
      </Suspense>
      {children}
    </>
  )
}
