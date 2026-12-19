"use client"

import * as React from "react"
import { Cell, Pie, PieChart } from "recharts"
import { Card } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { formatCurrency, cn } from "@/lib/utils"

const getSafeKey = (name: string) => `cat-${name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`

export interface CategoryBreakdownChartProps {
  data: { category: string; value: number; color: string; icon: string }[]
  currency?: string
  className?: string
}

export function CategoryBreakdownChart({
  data,
  currency = "USD",
  className,
}: CategoryBreakdownChartProps) {
  const [hoveredCategory, setHoveredCategory] = React.useState<string | null>(null)

  const totalExpense = React.useMemo(() => {
    return data.reduce((sum, d) => sum + (d.value || 0), 0)
  }, [data])

  const sortedData = React.useMemo(() => {
    return [...data]
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [data])

  // Capped at top 5 + "Others" aggregation for pie chart readability
  const pieData = React.useMemo(() => {
    if (sortedData.length === 0) return []

    let items = sortedData
    if (sortedData.length > 5) {
      const top5 = sortedData.slice(0, 5)
      const othersVal = sortedData.slice(5).reduce((sum, d) => sum + d.value, 0)
      items = [
        ...top5,
        {
          category: "Others",
          value: othersVal,
          color: "var(--muted-foreground)",
          icon: "HelpCircle",
        },
      ]
    }

    return items
  }, [sortedData])

  const chartConfig = React.useMemo(() => {
    return pieData.reduce((acc, item) => {
      const safeKey = getSafeKey(item.category)
      acc[safeKey] = { label: item.category, color: item.color }
      return acc
    }, {} as ChartConfig)
  }, [pieData])

  return (
    <Card
      className={cn(
        "@container/card flex h-full flex-col justify-between border-border/50 p-5 shadow-xs",
        className
      )}
    >
      {/* Micro-header */}
      <div className="flex items-center justify-between pb-2 border-b border-border/30 gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/60 truncate min-w-0">
            category distribution
          </span>
          {sortedData.length > 0 && (
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-full bg-muted text-muted-foreground whitespace-nowrap shrink-0">
              {sortedData.length}
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono text-muted-foreground shrink-0">
          {formatCurrency(totalExpense * 100, currency)}
        </span>
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col justify-between min-h-0 pt-1">
        {sortedData.length === 0 ? (
          <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
            No expense transactions recorded.
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0 justify-between gap-2">
            {/* Half-donut arc gauge */}
            <div className="w-full flex items-center justify-center shrink-0">
              <ChartContainer
                config={chartConfig}
                className="w-full max-w-[220px] h-[95px] mx-auto overflow-visible"
              >
                <PieChart margin={{ top: 0, bottom: 0, left: 8, right: 8 }}>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="category"
                    cx="50%"
                    cy="95%"
                    startAngle={180}
                    endAngle={0}
                    innerRadius={54}
                    outerRadius={74}
                    cornerRadius={3}
                    paddingAngle={2}
                    minAngle={4}
                    stroke="var(--card)"
                    strokeWidth={2}
                    onMouseEnter={(_, index) => setHoveredCategory(pieData[index]?.category || null)}
                    onMouseLeave={() => setHoveredCategory(null)}
                  >
                    {pieData.map((entry) => {
                      const isHighlighted =
                        hoveredCategory === null ||
                        hoveredCategory === entry.category ||
                        (entry.category === "Others" && !pieData.slice(0, 5).some(p => p.category === hoveredCategory))
                      return (
                        <Cell
                          key={entry.category}
                          fill={entry.color}
                          fillOpacity={isHighlighted ? 1 : 0.35} className="transition-opacity duration-200 ease-in-out outline-none"
                        />
                      )
                    })}
                  </Pie>
                  <text x="50%" y="95%" textAnchor="middle" className="pointer-events-none">
                    <tspan
                      x="50%"
                      dy="-8"
                      className="fill-foreground text-xs font-extrabold tabular-nums tracking-tight font-mono"
                    >
                      {formatCurrency(totalExpense * 100, currency)}
                    </tspan>
                    <tspan
                      x="50%"
                      dy="13"
                      className="fill-muted-foreground text-[8px] font-bold uppercase tracking-wider font-mono"
                    >
                      Total
                    </tspan>
                  </text>
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent
                        hideLabel
                        formatter={(value, name, item) => {
                          const categoryName = String(name)
                          const color = item.payload?.color || item.color || item.payload?.fill
                          return (
                            <div className="flex flex-1 justify-between items-center leading-none gap-4">
                              <div className="flex items-center gap-1.5">
                                <div
                                  className="size-2.5 shrink-0 rounded-[2px]"
                                  style={/* eslint-disable shadcn/no-inline-styles -- dynamic runtime style */ { backgroundColor: color } /* eslint-enable shadcn/no-inline-styles */}
                                />
                                <span className="text-muted-foreground font-medium">{categoryName}</span>
                              </div>
                              <span className="font-mono font-bold text-foreground">
                                {formatCurrency(Number(value) * 100, currency)}
                              </span>
                            </div>
                          )
                        }}
                      />
                    }
                  />
                </PieChart>
              </ChartContainer>
            </div>

            {/* List of categories inside ScrollArea with constrained height */}
            <ScrollArea className="h-[95px] pr-2 w-full pt-2 border-t border-border/30">
              <div className="flex flex-col gap-0.5">
                {sortedData.map((entry) => {
                  const pct = totalExpense > 0 ? (entry.value / totalExpense) * 100 : 0
                  const isHovered =
                    hoveredCategory === entry.category ||
                    (hoveredCategory === "Others" && !pieData.slice(0, 5).some(p => p.category === entry.category))
                  return (
                    <div
                      key={entry.category}
                      className={cn(
                        "flex items-center justify-between gap-2.5 px-2 py-1 rounded-lg transition-colors cursor-default text-xs",
                        isHovered ? "bg-muted" : "hover:bg-muted/50"
                      )}
                      onMouseEnter={() => setHoveredCategory(entry.category)}
                      onMouseLeave={() => setHoveredCategory(null)}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={/* eslint-disable shadcn/no-inline-styles -- dynamic runtime style */ { backgroundColor: entry.color } /* eslint-enable shadcn/no-inline-styles */}
                        />
                        <span className="font-medium truncate text-foreground text-[11px]">
                          {entry.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                        <span className="text-muted-foreground text-[10px]">
                          {pct.toFixed(0)}%
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatCurrency(entry.value * 100, currency)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          </div>
        )}
      </div>
    </Card>
  )
}