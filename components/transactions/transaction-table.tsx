"use client"

import { useState, useEffect, useTransition, useOptimistic } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { AppButton as Button } from "@/components/shared/app-button"
import { StatusBadge as Badge } from "@/components/shared/status-badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  EmptyMedia,
  EmptyContent,
} from "@/components/ui/empty"
import { Transaction, Category, Wallet } from "@/types"
import { deleteTransaction, bulkDeleteTransactions } from "@/lib/actions/transactions"
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils"
import { toast } from "@/components/ui/toast"
import {
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeftRight,
  MoreHorizontal,
  Trash2,
  Edit,
  Eye,
  AlertTriangle,
  Loader2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Flag,
  RefreshCw,
  Plus,
  RotateCcw,
  FilterX,
  FileSpreadsheet,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"
import { BulkActionsToolbar } from "./bulk-actions-toolbar"
import Link from "next/link"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
} from "@/components/ui/pagination"
import { cn } from "cn"

interface TransactionTableProps {
  transactions: Transaction[]
  categories: Category[]
  wallets: Wallet[]
  totalCount: number
  currentPage: number
  pageSize: number
  sortBy?: "date" | "amount" | "description"
  sortOrder?: "asc" | "desc"
  hasAnyTransactions: boolean
  onEditClick: (transaction: Transaction) => void
}

function SortIcon({
  col,
  sortBy,
  sortOrder,
}: {
  col: "date" | "amount" | "description"
  sortBy: string
  sortOrder: string
}) {
  if (sortBy !== col) return <ArrowUpDown className="size-3 ml-1 opacity-40" />
  if (sortOrder === "asc") return <ArrowUp className="size-3 ml-1 text-primary" />
  return <ArrowDown className="size-3 ml-1 text-primary" />
}

export function TransactionTable({
  transactions,
  categories,
  wallets,
  totalCount,
  currentPage,
  pageSize,
  sortBy = "date",
  sortOrder = "desc",
  hasAnyTransactions,
  onEditClick,
}: TransactionTableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  // Selection states
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null)
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false)

  const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]))
  const walletMap = new Map(wallets.map((w) => [w._id.toString(), w]))

  // Optimistic updates for deletion
  const [optimisticTransactions, removeOptimisticTx] = useOptimistic(
    transactions,
    (state, idToDelete: string) => state.filter((tx) => tx._id.toString() !== idToDelete)
  )

  const toggleSelectAll = () => {
    if (selectedIds.length === optimisticTransactions.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(optimisticTransactions.map((tx) => tx._id.toString()))
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleDelete = async () => {
    if (!deletingTxId) return
    const id = deletingTxId

    const deletePromise = new Promise((resolve, reject) => {
      startTransition(async () => {
        try {
          removeOptimisticTx(id)
          const res = await deleteTransaction(id)
          if (res && !res.success) {
            reject(new Error(res.error || "Unauthorized"))
          } else {
            setSelectedIds((prev) => prev.filter((item) => item !== id))
            setDeletingTxId(null)
            router.refresh()
            resolve(true)
          }
        } catch (err) {
          reject(err)
        }
      })
    })

    toast.promise(deletePromise, {
      loading: "Deleting transaction...",
      success: "Transaction deleted successfully",
      error: (err: unknown) => getErrorMessage(err, "Failed to delete transaction"),
    })
  }

  const [focusedIndex, setFocusedIndex] = useState<number | null>(null)

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return
    const count = selectedIds.length

    const deletePromise = new Promise((resolve, reject) => {
      startTransition(async () => {
        try {
          const res = await bulkDeleteTransactions(selectedIds)
          if (res && !res.success) {
            reject(new Error(res.error || "Unauthorized"))
          } else {
            setSelectedIds([])
            setShowBulkDeleteDialog(false)
            router.refresh()
            resolve(true)
          }
        } catch (err) {
          reject(err)
        }
      })
    })

    toast.promise(deletePromise, {
      loading: `Deleting ${count} transactions...`,
      success: `${count} transactions deleted successfully`,
      error: (err: unknown) => getErrorMessage(err, "Failed to delete selected transactions"),
    })
  }

  // Keyboard navigation inside table: j/k to move, x/space to select, Delete to delete, Esc to clear
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest("[role='dialog']") ||
          target.closest("[role='menu']"))
      ) {
        return
      }

      if (e.key === "j" || (e.key === "ArrowDown" && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault()
        setFocusedIndex((prev) => {
          if (prev === null) return 0
          return Math.min(prev + 1, optimisticTransactions.length - 1)
        })
      } else if (e.key === "k" || (e.key === "ArrowUp" && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault()
        setFocusedIndex((prev) => {
          if (prev === null) return 0
          return Math.max(prev - 1, 0)
        })
      } else if (e.key === "x" || e.key === " ") {
        if (focusedIndex !== null && optimisticTransactions[focusedIndex]) {
          e.preventDefault()
          toggleSelect(optimisticTransactions[focusedIndex]._id.toString())
        }
      } else if (e.key === "Escape") {
        if (selectedIds.length > 0) {
          e.preventDefault()
          setSelectedIds([])
        } else if (focusedIndex !== null) {
          setFocusedIndex(null)
        }
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedIds.length > 0) {
          e.preventDefault()
          setShowBulkDeleteDialog(true)
        } else if (focusedIndex !== null && optimisticTransactions[focusedIndex]) {
          e.preventDefault()
          setDeletingTxId(optimisticTransactions[focusedIndex]._id.toString())
        }
      } else if (e.key === "e") {
        if (focusedIndex !== null && optimisticTransactions[focusedIndex]) {
          e.preventDefault()
          onEditClick(optimisticTransactions[focusedIndex])
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [focusedIndex, optimisticTransactions, selectedIds, onEditClick])

  // Pagination navigation
  const totalPages = Math.ceil(totalCount / pageSize)
  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("page", page.toString())
    router.push(`${pathname}?${params.toString()}`)
  }

  const handlePageSizeChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("pageSize", value)
    params.set("page", "1")
    router.push(`${pathname}?${params.toString()}`)
  }

  // Sort navigation
  const handleSort = (col: "date" | "amount" | "description") => {
    const params = new URLSearchParams(searchParams.toString())
    if (sortBy === col) {
      params.set("sortOrder", sortOrder === "asc" ? "desc" : "asc")
    } else {
      params.set("sortBy", col)
      params.set("sortOrder", "desc")
    }
    params.set("page", "1")
    router.push(`${pathname}?${params.toString()}`)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Floating Bulk Actions Toolbar */}
      <BulkActionsToolbar
        selectedIds={selectedIds}
        categories={categories}
        wallets={wallets}
        onClearSelection={() => setSelectedIds([])}
        onSuccess={() => {
          setSelectedIds([])
          router.refresh()
        }}
      />

      {!hasAnyTransactions ? (
        <div className="rounded-2xl border border-dashed border-border/40 py-16 text-center w-full bg-card">
          <Empty>
            <EmptyMedia className="bg-primary/5 text-primary">
              <ArrowLeftRight className="size-8" />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>No transactions yet</EmptyTitle>
              <EmptyDescription>Add your first transaction or import a statement to get started.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex flex-row flex-wrap justify-center gap-2.5 mt-2">
              <Button
                size="sm"
                onClick={() => window.dispatchEvent(new CustomEvent("dime:quick-add-transaction"))}
                className="gap-1.5 rounded-xl font-semibold cursor-pointer"
              >
                <Plus className="size-3.5" />
                Add Transaction
              </Button>
              {wallets.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => window.dispatchEvent(new CustomEvent("dime:open-import-csv"))}
                  className="gap-1.5 rounded-xl font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-500" />
                  Import CSV
                </Button>
              )}
            </EmptyContent>
          </Empty>
        </div>
      ) : optimisticTransactions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/40 py-16 text-center w-full bg-card">
          <Empty>
            <EmptyMedia className="bg-muted text-muted-foreground">
              <FilterX className="size-8" />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>No transactions found</EmptyTitle>
              <EmptyDescription>Adjust your filters or search to find what you&apos;re looking for.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex flex-row justify-center gap-2.5 mt-2">
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 rounded-xl font-semibold cursor-pointer"
                nativeButton={false}
                render={<Link href={pathname}><RotateCcw className="size-3.5" />Reset Filters</Link>}
              />
            </EmptyContent>
          </Empty>
        </div>
      ) : (
        <>
          {/* Main Table */}
          <div className="rounded-xl border border-border/40 overflow-hidden bg-card shadow-sm">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/40 hover:bg-transparent">
                    <TableHead className="w-12 text-center">
                      <Checkbox
                        checked={
                          optimisticTransactions.length > 0 &&
                          selectedIds.length === optimisticTransactions.length
                        }
                        onCheckedChange={toggleSelectAll}
                        disabled={optimisticTransactions.length === 0}
                      />
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider font-semibold">
                      <button
                        onClick={() => handleSort("description")}
                        className="flex items-center hover:text-foreground transition-colors"
                      >
                        Description
                        <SortIcon col="description" sortBy={sortBy} sortOrder={sortOrder} />
                      </button>
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider font-semibold">Category</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider font-semibold">Wallet</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider font-semibold">
                      <button
                        onClick={() => handleSort("date")}
                        className="flex items-center hover:text-foreground transition-colors"
                      >
                        Date
                        <SortIcon col="date" sortBy={sortBy} sortOrder={sortOrder} />
                      </button>
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider font-semibold text-right">
                      <button
                        onClick={() => handleSort("amount")}
                        className="flex items-center ml-auto hover:text-foreground transition-colors"
                      >
                        Amount
                        <SortIcon col="amount" sortBy={sortBy} sortOrder={sortOrder} />
                      </button>
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider font-semibold text-right w-20">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {optimisticTransactions.map((tx, index) => {
                    const category = categoryMap.get(tx.categoryId || "")
                    const wallet = walletMap.get(tx.walletId)
                    const isSelected = selectedIds.includes(tx._id.toString())
                    const isFocused = focusedIndex === index

                    let amountColor = "text-foreground"
                    let prefix = ""
                    let Icon = ArrowLeftRight

                    if (tx.type === "income") {
                      amountColor = "text-emerald-500 font-semibold"
                      prefix = "+"
                      Icon = ArrowUpRight
                    } else if (tx.type === "expense") {
                      amountColor = "text-rose-500 font-semibold"
                      prefix = "-"
                      Icon = ArrowDownRight
                    } else if (tx.type === "transfer") {
                      amountColor = "text-blue-500 font-semibold"
                      prefix = tx.transferType === "credit" ? "+" : "-"
                      Icon = ArrowLeftRight
                    }

                    return (
                      <TableRow
                        key={tx._id.toString()}
                        data-focused={isFocused}
                        onClick={() => setFocusedIndex(index)}
                        className={`border-border/40 ${isFocused
                          ? "ring-1 ring-inset ring-primary/60 bg-primary/10 hover:bg-primary/15"
                          : isSelected
                            ? "bg-primary/5 hover:bg-primary/10"
                            : "hover:bg-muted/40"
                          }`}
                      >
                        <TableCell className="text-center">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelect(tx._id.toString())}
                          />
                        </TableCell>
                        <TableCell className="font-medium max-w-50 truncate">
                          <Link
                            href={`/transactions/${tx._id.toString()}`}
                            className="flex items-center gap-2 group cursor-pointer"
                          >
                            <div className="p-1.5 rounded-full bg-muted flex items-center justify-center text-muted-foreground shrink-0 group-hover:bg-accent group-hover:text-primary transition-colors">
                              <Icon className="size-3.5" />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="truncate group-hover:underline text-foreground text-xs font-semibold">
                                {tx.description}
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                {tx.isRecurring && (
                                  <RefreshCw className="size-3 text-purple-500 shrink-0" />
                                )}
                                {tx.isFlagged && (
                                  <Flag className="size-3 text-rose-500 fill-rose-500/20 shrink-0" />
                                )}
                                {tx.needsReview && (
                                  <AlertTriangle className="size-3 text-amber-500 shrink-0" />
                                )}
                                {(tx.isRecurring || tx.isFlagged || tx.needsReview) && tx.notes && (
                                  <span className="text-muted-foreground/30 select-none text-[9px]">|</span>
                                )}
                                {tx.notes && (
                                  <span className="text-[10px] text-muted-foreground truncate max-w-xs">
                                    {tx.notes}
                                  </span>
                                )}
                              </div>
                            </div>
                          </Link>
                        </TableCell>
                        <TableCell>
                          {tx.splits && tx.splits.length > 0 ? (
                            <div className="flex flex-col gap-1 max-w-37.5">
                              <span className="text-[9px] uppercase font-bold text-muted-foreground tracking-wider select-none">Split ({tx.splits.length})</span>
                              <div className="flex flex-wrap gap-1">
                                {tx.splits.slice(0, 2).map((split, i) => {
                                  const splitCat = categoryMap.get(split.categoryId)
                                  return (
                                    <Badge key={split.id || i} variant="outline" className="text-[9px] px-1.5 py-0.5 whitespace-nowrap bg-muted/30 max-w-30 truncate">
                                      <span
                                        className="size-1 rounded-full shrink-0 mr-1"
                                        style={/* eslint-disable shadcn/no-inline-styles -- dynamic runtime style */ { backgroundColor: splitCat?.color || "gray" } /* eslint-enable shadcn/no-inline-styles */}
                                      />
                                      {splitCat?.name || "Uncategorized"}
                                    </Badge>
                                  )
                                })}
                                {tx.splits.length > 2 && (
                                  <Badge variant="outline" className="text-[9px] px-1 py-0.5 text-muted-foreground bg-muted/10">
                                    +{tx.splits.length - 2} more
                                  </Badge>
                                )}
                              </div>
                            </div>
                          ) : category ? (
                            <div className="flex items-center gap-2">
                              <span
                                className="size-2 rounded-full shrink-0"
                                style={/* eslint-disable shadcn/no-inline-styles -- dynamic runtime style */ { backgroundColor: category.color || "gray" } /* eslint-enable shadcn/no-inline-styles */}
                              />
                              <span className="text-xs">{category.name}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {wallet ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="size-2.5 rounded-full border border-border/40 shrink-0"
                                style={/* eslint-disable shadcn/no-inline-styles -- dynamic runtime style */ { backgroundColor: wallet.color || "gray" } /* eslint-enable shadcn/no-inline-styles */}
                              />
                              <span className="text-xs font-medium">{wallet.name}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(tx.date)}
                        </TableCell>
                        <TableCell className="text-right text-sm whitespace-nowrap">
                          <span className={amountColor}>
                            {prefix} {formatCurrency(tx.amount, tx.currency)}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-8 p-0" disabled={isPending}>
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="size-4" />
                              </Button>} />
                            <DropdownMenuContent align="end" className="w-40 bg-popover border border-border/40 shadow-md">
                              <DropdownMenuGroup>
                                <DropdownMenuLabel className="text-xs text-muted-foreground">Actions</DropdownMenuLabel>
                                <DropdownMenuItem className="gap-2 text-xs" render={<Link href={`/transactions/${tx._id.toString()}`}>
                                    <Eye className="size-3.5" /> View Details
                                  </Link>} />
                                <DropdownMenuItem onClick={() => onEditClick(tx)} className="gap-2 text-xs">
                                  <Edit className="size-3.5" /> Edit Details
                                </DropdownMenuItem>
                              </DropdownMenuGroup>
                              <DropdownMenuSeparator className="border-border/40" />
                              <DropdownMenuGroup>
                                <DropdownMenuItem
                                  onClick={() => setDeletingTxId(tx._id.toString())}
                                  className="gap-2 text-xs text-rose-600 dark:text-rose-400 focus:bg-destructive/15 focus:text-destructive"
                                >
                                  <Trash2 className="size-3.5" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Pagination Footer */}
          <div className="flex w-full flex-col-reverse items-center justify-between gap-4 overflow-auto p-1 sm:flex-row sm:gap-8 py-2">
            <div className="flex-1 whitespace-nowrap text-muted-foreground text-sm">
              {selectedIds.length} of {totalCount} row(s) selected.
            </div>
            <div className="flex flex-col-reverse items-center gap-4 sm:flex-row sm:gap-6 lg:gap-8">
              <div className="flex items-center space-x-2">
                <p className="whitespace-nowrap font-medium text-sm">Rows per page</p>
                <Select
                  value={`${pageSize}`}
                  onValueChange={(val) => { if (val) handlePageSizeChange(val) }}
                >
                  <SelectTrigger className="h-8 w-18 data-size:h-8 border-border/40">
                    <SelectValue placeholder={pageSize} />
                  </SelectTrigger>
                  <SelectContent side="top" className="border-border/40 bg-popover">
                    {[10, 20, 30, 40, 50].map((size) => (
                      <SelectItem key={size} value={`${size}`}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-center font-medium text-sm">
                Page {currentPage} of {totalPages || 1}
              </div>
              <Pagination className="w-auto mx-0">
                <PaginationContent className="gap-1">
                  {/* First Page */}
                  <PaginationItem>
                    <PaginationLink
                      href="#"
                      aria-label="Go to first page"
                      size="icon"
                      onClick={(e) => {
                        e.preventDefault()
                        if (currentPage > 1 && !isPending) handlePageChange(1)
                      }}
                      className={cn(
                        (currentPage <= 1 || isPending) && "pointer-events-none opacity-50"
                      )}
                    >
                      <ChevronsLeft className="size-4" />
                    </PaginationLink>
                  </PaginationItem>

                  {/* Previous Page */}
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (currentPage > 1 && !isPending) handlePageChange(currentPage - 1)
                      }}
                      className={cn(
                        (currentPage <= 1 || isPending) && "pointer-events-none opacity-50"
                      )}
                    />
                  </PaginationItem>

                  {/* Next Page */}
                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (currentPage < totalPages && !isPending) handlePageChange(currentPage + 1)
                      }}
                      className={cn(
                        (currentPage >= totalPages || isPending) && "pointer-events-none opacity-50"
                      )}
                    />
                  </PaginationItem>
                  <PaginationItem className="hidden sm:inline-block">
                    <PaginationLink
                      href="#"
                      aria-label="Go to last page"
                      size="icon"
                      onClick={(e) => {
                        e.preventDefault()
                        if (currentPage < totalPages && !isPending) handlePageChange(totalPages)
                      }}
                      className={cn(
                        (currentPage >= totalPages || isPending) && "pointer-events-none opacity-50"
                      )}
                    >
                      <ChevronsRight className="size-4" />
                    </PaginationLink>
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </div>
        </>
      )}

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingTxId} onOpenChange={(open) => !open && setDeletingTxId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
              <Trash2 />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this transaction? This will permanently adjust the associated wallet&apos;s balance.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleDelete} disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" data-icon="inline-start" />}
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Alert */}
      <AlertDialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
              <AlertTriangle />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete {selectedIds.length} Transactions</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the {selectedIds.length} selected transactions? This will permanently revert all their balance modifications in their respective wallets.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleBulkDelete} disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" data-icon="inline-start" />}
              Delete Selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
