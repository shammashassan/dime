"use client"

import { useState, useEffect } from "react"
import { TransactionTable } from "./transaction-table"
import { TransactionFilters } from "./transaction-filters"
import { AddTransactionDialog } from "./add-transaction-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TransactionForm } from "./transaction-form"
import { Category, Wallet, Transaction } from "@/types"
import { AppButton as Button } from "@/components/shared/app-button"
import { Download, ArrowLeftRight, FileSpreadsheet } from "lucide-react"
import { formatDate } from "@/lib/utils"
import { CSVImportModal } from "./csv-import-modal"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import { expandTransactions } from "@/lib/calculations/split-utils"

interface TransactionsViewProps {
  transactions: Transaction[]
  categories: Category[]
  wallets: Wallet[]
  totalCount: number
  currentPage: number
  pageSize: number
  sortBy?: "date" | "amount" | "description"
  sortOrder?: "asc" | "desc"
  hasAnyTransactions: boolean
  defaultWalletId?: string
  defaultCurrency?: string
}

export function TransactionsView({
  transactions,
  categories,
  wallets,
  totalCount,
  currentPage,
  pageSize,
  sortBy = "date",
  sortOrder = "desc",
  hasAnyTransactions,
  defaultWalletId,
  defaultCurrency = "USD",
}: TransactionsViewProps) {
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  // Listen for open-import-csv event from empty states or shortcuts
  useEffect(() => {
    const handleOpenImport = () => setImportOpen(true)
    window.addEventListener("dime:open-import-csv", handleOpenImport)
    return () => window.removeEventListener("dime:open-import-csv", handleOpenImport)
  }, [])

  const handleExportSummaryCSV = () => {
    const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]))
    const walletMap = new Map(wallets.map((w) => [w._id.toString(), w]))

    const headers = [
      "Date",
      "Description",
      "Type",
      "Category",
      "Wallet",
      "Amount",
      "Currency",
      "Tags",
      "Notes",
    ]
    const rows = transactions.map((tx) => [
      formatDate(tx.date),
      tx.description,
      tx.type,
      tx.splits && tx.splits.length > 0
        ? `Split: ${tx.splits.map(s => `${categoryMap.get(s.categoryId)?.name || "Uncategorized"} (${s.amount / 100})`).join(" | ")}`
        : (categoryMap.get(tx.categoryId || "")?.name || "Uncategorized"),
      walletMap.get(tx.walletId)?.name || "Unknown",
      tx.amount / 100,
      tx.currency,
      tx.tags.join("; "),
      tx.notes || "",
    ])

    downloadCSV(headers, rows, `dime_transactions_summary_${new Date().toISOString().split("T")[0]}.csv`)
  }

  const handleExportExpandedCSV = () => {
    const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]))
    const walletMap = new Map(wallets.map((w) => [w._id.toString(), w]))

    const headers = [
      "Date",
      "Description",
      "Type",
      "Category",
      "Wallet",
      "Amount",
      "Currency",
      "Tags",
      "Notes",
      "Is Split Part",
    ]
    
    const expandedTxs = expandTransactions(transactions)
    const rows = expandedTxs.map((tx) => [
      formatDate(tx.date),
      tx.description,
      tx.type,
      categoryMap.get(tx.categoryId || "")?.name || "Uncategorized",
      walletMap.get(tx.walletId)?.name || "Unknown",
      tx.amount / 100,
      tx.currency,
      tx.tags.join("; "),
      tx.notes || "",
      tx._isVirtualSplit ? "Yes" : "No",
    ])

    downloadCSV(headers, rows, `dime_transactions_expanded_${new Date().toISOString().split("T")[0]}.csv`)
  }

  const downloadCSV = (headers: string[], rows: (string | number | boolean | null | undefined)[][], filename: string) => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.map((field) => `"${field}"`).join(","))].join("\n")

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement("a")
    link.setAttribute("href", encodedUri)
    link.setAttribute("download", filename)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-primary/10 text-primary rounded-2xl shrink-0 mt-0.5">
            <ArrowLeftRight className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Transactions</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Track and manage your income, expenses, and wallet transfers.
            </p>
          </div>
        </div>
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center gap-2 w-full lg:w-auto">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button
                  variant="outline"
                  size="sm"
                  className="flex-1 lg:flex-initial h-10 border-border/40 text-xs font-semibold gap-1.5 rounded-xl shadow-sm hover:bg-muted/50 cursor-pointer"
                  disabled={transactions.length === 0}
                >
                  <Download className="size-4" />
                  Export CSV
                </Button>} />
              <DropdownMenuContent align="end" className="w-52 bg-popover border border-border/40 shadow-md">
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={handleExportSummaryCSV} className="text-xs gap-2 cursor-pointer">
                    Export Summary CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportExpandedCSV} className="text-xs gap-2 cursor-pointer">
                    Export Expanded Splits CSV
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {wallets.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setImportOpen(true)}
                className="flex-1 lg:flex-initial h-10 border-border/40 text-xs font-semibold gap-1.5 rounded-xl shadow-sm hover:bg-muted/50 cursor-pointer"
              >
                <FileSpreadsheet className="size-4 text-emerald-500" />
                Import CSV
              </Button>
            )}
          </div>
          {wallets.length > 0 ? (
            <div className="w-full lg:w-auto">
              <AddTransactionDialog
                categories={categories}
                wallets={wallets}
                defaultWalletId={defaultWalletId}
              />
            </div>
          ) : (
            <span className="text-sm text-muted-foreground italic lg:w-auto">Create a wallet first to add transactions.</span>
          )}
        </div>
      </div>

      {/* Filters */}
      <TransactionFilters
        categories={categories}
        wallets={wallets}
        defaultCurrency={defaultCurrency}
      />

      {/* Table */}
      <TransactionTable
        transactions={transactions}
        categories={categories}
        wallets={wallets}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        sortBy={sortBy}
        sortOrder={sortOrder}
        hasAnyTransactions={hasAnyTransactions}
        onEditClick={(tx) => setEditingTransaction(tx)}
      />

      {/* Edit Dialog */}
      <Dialog open={!!editingTransaction} onOpenChange={(open) => !open && setEditingTransaction(null)}>
        <DialogContent className="max-w-lg overflow-y-auto max-h-[90vh] min-w-0">
          <DialogHeader>
            <DialogTitle>Edit Transaction</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            {editingTransaction && (
              <TransactionForm
                categories={categories}
                wallets={wallets}
                transactions={transactions}
                initialTransaction={editingTransaction}
                onSuccess={() => setEditingTransaction(null)}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* CSV Import Modal */}
      {wallets.length > 0 && (
        <CSVImportModal
          open={importOpen}
          onOpenChange={setImportOpen}
          wallets={wallets}
          categories={categories}
        />
      )}
    </div>
  )
}
