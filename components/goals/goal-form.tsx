"use client"

import React, { useEffect, useState } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { GoalInput } from "@/lib/schemas/goal.schema"
import { Goal } from "@/types"
import { createGoal, updateGoal } from "@/lib/actions/goals"
import { toast } from "@/components/ui/toast"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/shared/responsive-dialog"
import { AppButton as Button } from "@/components/shared/app-button"
import { InputGroup, InputGroupInput } from "@/components/ui/input-group"
import { 
  FieldGroup, 
  Field, 
  FieldLabel, 
  FieldError 
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { CalendarIcon, Target, PiggyBank, Car, Home, Gift, Gamepad2, Plane, Laptop } from "lucide-react"
import { format } from "date-fns"

const ICONS = ["Target", "PiggyBank", "Car", "Home", "Gift", "Gamepad2", "Plane", "Laptop"]
const COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#06b6d4", "#64748b"]
const CURRENCIES = ["USD", "EUR", "GBP", "INR", "JPY", "CAD", "AUD", "SGD"]

const ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  Target,
  PiggyBank,
  Car,
  Home,
  Gift,
  Gamepad2,
  Plane,
  Laptop,
}

const clientGoalSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  targetAmount: z.number().positive("Target amount must be greater than 0"),
  currentAmount: z.number().nonnegative("Current amount cannot be negative"),
  currency: z.string().length(3, "Currency code must be exactly 3 characters"),
  targetDate: z.date(),
  walletId: z.string().optional().nullable(),
  color: z.string().regex(/^#[0-9A-F]{6}$/i, "Must be a valid hex color"),
  icon: z.string().min(1),
})

type GoalClientInput = z.infer<typeof clientGoalSchema>

interface GoalFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal?: Goal // If provided, we are editing
}

export function GoalFormDialog({ open, onOpenChange, goal }: GoalFormDialogProps) {
  const isEditing = !!goal
  const [isSubmitting, setIsSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    formState: { errors },
  } = useForm<GoalClientInput>({
    resolver: zodResolver(clientGoalSchema),
    defaultValues: {
      name: "",
      targetAmount: 0,
      currentAmount: 0,
      currency: "USD",
      targetDate: new Date(),
      color: "#8b5cf6",
      icon: "Target",
    },
  })

  // Reset form when dialog opens/closes or goal changes
  useEffect(() => {
    if (open) {
      if (goal) {
        reset({
          name: goal.name,
          targetAmount: goal.targetAmount / 100, // Convert to decimal dollars
          currentAmount: goal.currentAmount / 100,
          currency: goal.currency,
          targetDate: new Date(goal.targetDate),
          color: goal.color,
          icon: goal.icon,
        })
      } else {
        reset({
          name: "",
          targetAmount: 0,
          currentAmount: 0,
          currency: "USD",
          targetDate: new Date(new Date().setMonth(new Date().getMonth() + 6)), // 6 months from now
          color: "#8b5cf6",
          icon: "Target",
        })
      }
    }
  }, [open, goal, reset])

  const onSubmit = async (data: GoalClientInput) => {
    setIsSubmitting(true)
    try {
      // Map decimal input values to integers (cents) before submitting
      const payload: GoalInput = {
        ...data,
        targetAmount: Math.round(data.targetAmount * 100),
        currentAmount: Math.round((data.currentAmount || 0) * 100),
      }

      let res
      if (isEditing && goal) {
        res = await updateGoal(goal._id.toString(), payload)
        if (res && res.success) {
          toast.add({ title: `Goal "${data.name}" updated successfully`, type: "success" })
          onOpenChange(false)
        } else {
          toast.add({ title: res?.error || "Failed to update goal", type: "error" })
        }
      } else {
        res = await createGoal(payload)
        if (res && res.success) {
          toast.add({ title: `Goal "${data.name}" created successfully`, type: "success" })
          onOpenChange(false)
        } else {
          toast.add({ title: res?.error || "Failed to create goal", type: "error" })
        }
      }
    } catch (err) {
      console.error(err)
      toast.add({ title: "An error occurred during submission", type: "error" })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Format date for the input element
  watch("targetDate")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto min-w-0">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Savings Goal" : "Create Savings Goal"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 pt-2">
          <FieldGroup>
            {/* Goal Name */}
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="goal-name">Goal Name</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="goal-name"
                  {...register("name")}
                  placeholder="e.g. Europe Trip, Emergency Fund"
                  aria-invalid={!!errors.name}
                />
              </InputGroup>
              {errors.name && <FieldError>{errors.name?.message}</FieldError>}
            </Field>

            {/* Target Amount */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field data-invalid={!!errors.targetAmount}>
                <FieldLabel htmlFor="target-amount">Target Amount</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="target-amount"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    {...register("targetAmount", { valueAsNumber: true })}
                    aria-invalid={!!errors.targetAmount}
                  />
                </InputGroup>
                {errors.targetAmount && <FieldError>{errors.targetAmount?.message}</FieldError>}
              </Field>

              {/* Initial Saved Balance */}
              <Field data-invalid={!!errors.currentAmount}>
                <FieldLabel htmlFor="current-amount">Already Saved</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="current-amount"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    disabled={isEditing}
                    {...register("currentAmount", { valueAsNumber: true })}
                    aria-invalid={!!errors.currentAmount}
                  />
                </InputGroup>
                {errors.currentAmount && <FieldError>{errors.currentAmount?.message}</FieldError>}
              </Field>
            </div>

            {/* Currency & Target Date */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field data-invalid={!!errors.currency}>
                <FieldLabel htmlFor="goal-currency-trigger">Currency</FieldLabel>
                <Controller
                  control={control}
                  name="currency"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="goal-currency-trigger"
                        aria-invalid={!!errors.currency}
                        aria-describedby={errors.currency ? "goal-currency-error" : undefined}
                        className="h-10 rounded-xl"
                      >
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectGroup>
                          {CURRENCIES.map((cur) => (
                            <SelectItem key={cur} value={cur} className="cursor-pointer">
                              {cur}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.currency && <FieldError id="goal-currency-error">{errors.currency?.message}</FieldError>}
              </Field>

              <Field data-invalid={!!errors.targetDate}>
                <FieldLabel>Target Date</FieldLabel>
                <Controller
                  control={control}
                  name="targetDate"
                  render={({ field }) => (
                    <Popover>
                      <PopoverTrigger render={<Button
                          variant="outline"
                          type="button"
                          className="w-full justify-start font-normal min-w-0"
                        >
                          <CalendarIcon className="mr-2 size-4 text-muted-foreground shrink-0" />
                          <span className="truncate flex-1 text-left">
                            {field.value ? format(new Date(field.value), "PP") : "Pick a date"}
                          </span>
                        </Button>} />
                      <PopoverContent className="w-auto p-0 border border-border/40 shadow-lg" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value ? new Date(field.value) : undefined}
                          onSelect={(val) => val && field.onChange(val)}
                        />
                      </PopoverContent>
                    </Popover>
                  )}
                />
                {errors.targetDate && <FieldError>{errors.targetDate?.message}</FieldError>}
              </Field>
            </div>

            {/* Icon selection */}
            <Field data-invalid={!!errors.icon}>
              <FieldLabel>Select Icon</FieldLabel>
              <Controller
                control={control}
                name="icon"
                render={({ field }) => (
                  <div className="flex flex-wrap gap-2">
                    {ICONS.map((ico) => {
                      const IconComp = ICON_COMPONENTS[ico] || Target
                      const isSelected = field.value === ico
                      return (
                        <button
                          key={ico}
                          type="button"
                          onClick={() => field.onChange(ico)}
                          className={`flex size-9 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                            isSelected 
                              ? "border-primary bg-primary/10 text-primary scale-110 shadow-xs" 
                              : "border-border/40 hover:bg-muted"
                          }`}
                        >
                          <IconComp className="size-4.5" />
                        </button>
                      )
                    })}
                  </div>
                )}
              />
              {errors.icon && <FieldError>{errors.icon?.message}</FieldError>}
            </Field>

            {/* Color selection */}
            <Field data-invalid={!!errors.color}>
              <FieldLabel>Color Accent</FieldLabel>
              <Controller
                control={control}
                name="color"
                render={({ field }) => (
                  <div className="flex gap-2 flex-wrap">
                    {COLORS.map((col) => {
                      const isSelected = field.value === col
                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => field.onChange(col)}
                          className={`size-7 rounded-full transition-all border border-black/10 cursor-pointer ${
                            isSelected ? "scale-125 ring-2 ring-primary ring-offset-2" : "hover:scale-110"
                          }`}
                          style={/* eslint-disable shadcn/no-inline-styles -- dynamic runtime style */ { backgroundColor: col } /* eslint-enable shadcn/no-inline-styles */}
                        />
                      )
                    })}
                  </div>
                )}
              />
              {errors.color && <FieldError>{errors.color?.message}</FieldError>}
            </Field>
          </FieldGroup>

          <DialogFooter className="gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="rounded-xl font-semibold cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl font-bold cursor-pointer"
            >
              {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Create Goal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
