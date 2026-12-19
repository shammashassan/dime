"use client";

import * as React from "react";
import { useState, useMemo, useEffect } from "react";
import { Notification } from "@/types";
import { AppButton as Button } from "@/components/shared/app-button";
import {
  Item,
  ItemGroup,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@/components/ui/item";
import { StatusBadge as Badge } from "@/components/shared/status-badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
} from "@/components/ui/alert-dialog";
import {
  Bell,
  Clock,
  ChevronRight,
  CheckCheck,
  Search,
  X,
  Filter,
  MoreVertical,
  Trash2,
  MailCheck,
  AlertTriangle,
  Calendar,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import { useNotifications } from "./notifications-provider";
import { toast } from "@/components/ui/toast";
import Link from "next/link";
import { useQueryState } from "nuqs";
import { cn } from "cn";

interface NotificationsContentProps {
  initialNotifications?: Notification[];
}

function NotificationIcon({
  image,
  title,
  type,
}: {
  image?: string | null;
  title: string;
  type?: string;
}) {
  if (image) {
    return (
      <ItemMedia variant="image" className="mt-0.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt={title} className="rounded-sm" />
      </ItemMedia>
    );
  }

  let Icon = Bell;
  let bgClass = "bg-primary/10";
  let colorClass = "!text-primary";

  if (type === "budget_alert" || type?.includes("budget") || type?.includes("overdue")) {
    Icon = AlertTriangle;
    bgClass = "bg-destructive/10";
    colorClass = "!text-destructive";
  } else if (type?.startsWith("loan")) {
    Icon = Clock;
    bgClass = "bg-amber-500/10";
    colorClass = "!text-amber-500";
  } else if (type?.startsWith("subscription") || type?.startsWith("bill")) {
    Icon = Calendar;
    bgClass = "bg-blue-500/10";
    colorClass = "!text-blue-500";
  } else if (type?.startsWith("goal")) {
    Icon = type === "goal_achieved" ? Trophy : Target;
    bgClass = "bg-emerald-500/10";
    colorClass = "!text-emerald-500";
  } else if (type === "workspace" || type?.startsWith("shared")) {
    Icon = Users;
    bgClass = "bg-indigo-500/10";
    colorClass = "!text-indigo-500";
  }

  return (
    <ItemMedia className="mt-0.5">
      <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", bgClass, colorClass)}>
        <Icon className={cn("size-4", colorClass, "[&_*]:!text-inherit [&_*]:!stroke-current")} />
      </div>
    </ItemMedia>
  );
}

export function NotificationsContent({
  initialNotifications,
}: NotificationsContentProps) {
  const {
    notifications: contextNotifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    clearRead,
    clearAll,
  } = useNotifications();

  // URL state filters (Nuqs)
  const [statusFilter, setStatusFilter] = useQueryState("status", {
    defaultValue: "all",
  });
  const [typeFilter, setTypeFilter] = useQueryState("type", {
    defaultValue: "all",
  });
  const [q, setQ] = useQueryState("q", { defaultValue: "" });

  const currentQ = q ?? "";
  const [searchValue, setSearchValue] = useState(currentQ);

  // Debounce search update to URL
  useEffect(() => {
    const handler = setTimeout(() => {
      setQ(searchValue || null);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchValue, setQ]);

  // Sync external URL changes
  useEffect(() => {
    setSearchValue(currentQ);
  }, [currentQ]);

  // Dialog state
  const [isClearReadOpen, setIsClearReadOpen] = useState(false);
  const [isClearAllOpen, setIsClearAllOpen] = useState(false);

  // Fallback to initialNotifications from SSR before provider hydrates
  const [hasSynced, setHasSynced] = useState(false);
  useEffect(() => {
    if (contextNotifications.length > 0) {
      setHasSynced(true);
    }
  }, [contextNotifications]);

  const allNotifications = useMemo(() => {
    return hasSynced || contextNotifications.length > 0
      ? contextNotifications
      : initialNotifications || [];
  }, [hasSynced, contextNotifications, initialNotifications]);

  const readItems = useMemo(
    () => allNotifications.filter((n) => !!n.readAt),
    [allNotifications]
  );

  // Filtered list
  const filteredNotifications = useMemo(() => {
    return allNotifications.filter((n) => {
      // 1. Status Filter
      if (statusFilter === "unread" && n.readAt) return false;
      if (statusFilter === "read" && !n.readAt) return false;

      // 2. Type Filter
      if (typeFilter === "budgets") {
        if (!n.type?.includes("budget")) return false;
      } else if (typeFilter === "bills_subs") {
        if (!n.type?.startsWith("bill") && !n.type?.startsWith("subscription")) return false;
      } else if (typeFilter === "loans") {
        if (!n.type?.startsWith("loan")) return false;
      } else if (typeFilter === "goals") {
        if (!n.type?.startsWith("goal")) return false;
      } else if (typeFilter === "shared") {
        if (!n.type?.startsWith("shared") && n.type !== "workspace") return false;
      } else if (typeFilter === "system") {
        const isKnownType =
          n.type?.includes("budget") ||
          n.type?.startsWith("bill") ||
          n.type?.startsWith("subscription") ||
          n.type?.startsWith("loan") ||
          n.type?.startsWith("goal") ||
          n.type?.startsWith("shared") ||
          n.type === "workspace";
        if (isKnownType && n.type !== "system") return false;
      }

      // 3. Search query
      if (currentQ.trim()) {
        const query = currentQ.toLowerCase();
        const matchesTitle = n.title?.toLowerCase().includes(query);
        const matchesMessage = n.message?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesMessage) return false;
      }

      return true;
    });
  }, [allNotifications, statusFilter, typeFilter, currentQ]);

  // Group notifications by date
  const groupNotifications = (list: Notification[]) => {
    const today: Notification[] = [];
    const yesterday: Notification[] = [];
    const older: Notification[] = [];
    const todayStr = new Date().toDateString();
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yStr = yDate.toDateString();
    list.forEach((n) => {
      const d = new Date(n.createdAt).toDateString();
      if (d === todayStr) today.push(n);
      else if (d === yStr) yesterday.push(n);
      else older.push(n);
    });
    return { today, yesterday, older };
  };

  const { today, yesterday, older } = groupNotifications(filteredNotifications);

  const handleNotificationClick = async (id: string) => {
    await markAsRead(id);
  };

  const handleMarkAllAsRead = async () => {
    setHasSynced(true);
    const promise = markAllAsRead();
    toast.promise(promise, {
      loading: "Marking all as read...",
      success: "All notifications marked as read",
      error: "Failed to mark notifications as read",
    });
  };

  const handleClearRead = async () => {
    setHasSynced(true);
    const promise = clearRead();
    toast.promise(promise, {
      loading: "Clearing read notifications...",
      success: "Read notifications cleared",
      error: "Failed to clear notifications",
    });
  };

  const handleClearAll = async () => {
    setHasSynced(true);
    const promise = clearAll();
    toast.promise(promise, {
      loading: "Clearing all notifications...",
      success: "All notifications cleared",
      error: "Failed to clear notifications",
    });
  };

  const resetFilters = () => {
    setStatusFilter(null);
    setTypeFilter(null);
    setSearchValue("");
    setQ(null);
  };

  const hasActiveFilters =
    statusFilter !== "all" || typeFilter !== "all" || !!currentQ.trim();

  const renderSection = (title: string, list: Notification[]) => {
    if (list.length === 0) return null;
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground px-1">
          {title}
        </h3>
        <ItemGroup>
          {list.map((n) => {
            const hasLink = !!n.link;
            const idStr = n._id ? n._id.toString() : "";

            return (
              <Item
                key={idStr}
                variant={!n.readAt ? "muted" : "outline"}
                className="items-start md:items-center justify-between cursor-pointer rounded-2xl"
                render={
                  hasLink ? (
                    <Link
                      href={n.link!}
                      onClick={() => {
                        if (!n.readAt) {
                          handleNotificationClick(idStr);
                        }
                      }}
                    />
                  ) : undefined
                }
                onClick={
                  !hasLink
                    ? () => handleNotificationClick(idStr)
                    : undefined
                }
                role={!hasLink ? "button" : undefined}
                tabIndex={!hasLink ? 0 : undefined}
                onKeyDown={
                  !hasLink
                    ? (e) =>
                        e.key === "Enter" &&
                        handleNotificationClick(idStr)
                    : undefined
                }
              >
                <NotificationIcon
                  type={n.type}
                  image={n.image}
                  title={n.title}
                />

                <ItemContent className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ItemTitle>{n.title}</ItemTitle>
                    {!n.readAt && <Badge variant="secondary">New</Badge>}
                  </div>
                  <ItemDescription className="text-xs leading-relaxed mt-0.5">
                    {n.message}
                  </ItemDescription>
                  <span className="text-[10px] text-muted-foreground/60 font-medium mt-1 block">
                    {new Date(n.createdAt).toLocaleDateString()}{" "}
                    {new Date(n.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </ItemContent>

                <ItemActions className="self-end md:self-center shrink-0 mt-3 md:mt-0 ml-auto">
                  {hasLink && <ChevronRight className="size-4" />}
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      </div>
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-6 pb-12 w-full min-w-0">
      {/* Header Section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary shrink-0">
              <Bell className="size-6" />
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-black tracking-tight md:text-4xl bg-clip-text text-transparent bg-linear-to-r from-foreground to-foreground/60">
                Notifications
              </h1>
              <Badge variant="secondary">
                {unreadCount} Unread
              </Badge>
            </div>
          </div>
          <p className="text-base sm:text-lg text-muted-foreground/80 max-w-2xl font-medium">
            View and manage your alerts, reminders, and activities.
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            onClick={handleMarkAllAsRead}
            variant="outline"
            size="sm"
            className="w-full sm:w-auto font-semibold"
            disabled={unreadCount === 0}
          >
            <CheckCheck className="size-3.5" />
            <span>Mark all as read</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="shrink-0"
                  disabled={allNotifications.length === 0}
                />
              }
            >
              <MoreVertical className="size-4" />
              <span className="sr-only">Notification options</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                onClick={() => setIsClearReadOpen(true)}
                disabled={readItems.length === 0}
                className="whitespace-nowrap"
              >
                <MailCheck className="size-4 shrink-0" />
                <span className="flex-1">Clear read</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  ({readItems.length})
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setIsClearAllOpen(true)}
                disabled={allNotifications.length === 0}
                variant="destructive"
                className="whitespace-nowrap"
              >
                <Trash2 className="size-4 shrink-0" />
                <span>Clear all</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Filter and Search Controls (Replaces separator) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Status Tabs Navigation */}
        <Tabs
          value={statusFilter}
          onValueChange={(val) => setStatusFilter(val as string)}
          className="w-full sm:w-auto"
        >
          <TabsList className="grid grid-cols-3 w-full sm:w-auto min-w-[280px]">
            <TabsTrigger value="all" className="gap-1.5">
              All
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {allNotifications.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="unread" className="gap-1.5">
              Unread
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {unreadCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="read" className="gap-1.5">
              Read
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {readItems.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Filter and Search Bar */}
        <div className="flex items-center gap-2 flex-1 sm:max-w-md ml-auto">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <Input
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search notifications..."
              className="h-8 pl-8 pr-8"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => {
                  setSearchValue("");
                  setQ(null);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
                <span className="sr-only">Clear search</span>
              </button>
            )}
          </div>

          {/* Type Category Filter */}
          <Select
            value={typeFilter}
            onValueChange={(val) => setTypeFilter(val as string)}
          >
            <SelectTrigger className="w-[140px] h-8 shrink-0">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="budgets">Budgets</SelectItem>
              <SelectItem value="bills_subs">Bills & Subs</SelectItem>
              <SelectItem value="loans">Loans & Debts</SelectItem>
              <SelectItem value="goals">Goals</SelectItem>
              <SelectItem value="shared">Shared & Social</SelectItem>
              <SelectItem value="system">System Alerts</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Content Section */}
      <div>
        {allNotifications.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Bell className="size-5" />
              </EmptyMedia>
              <EmptyTitle>You&apos;re all caught up</EmptyTitle>
              <EmptyDescription>
                You don&apos;t have any notifications right now. New
                alerts, reminders, and activities will appear here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : filteredNotifications.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Filter className="size-5" />
              </EmptyMedia>
              <EmptyTitle>No notifications match your filters</EmptyTitle>
              <EmptyDescription>
                Try adjusting your search query or selecting a different
                filter category.
              </EmptyDescription>
            </EmptyHeader>
            {hasActiveFilters && (
              <EmptyContent>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                >
                  Reset all filters
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <div className="flex flex-col gap-8">
            {renderSection("Today", today)}
            {renderSection("Yesterday", yesterday)}
            {renderSection("Earlier", older)}
          </div>
        )}
      </div>

      {/* Clear Read Confirmation */}
      <AlertDialog open={isClearReadOpen} onOpenChange={setIsClearReadOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia><Trash2 className="text-destructive" /></AlertDialogMedia>
            <AlertDialogTitle>Clear read notifications?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all {readItems.length} read notifications from
              your feed. Unread notifications will remain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setIsClearReadOpen(false);
                handleClearRead();
              }}
            >
              Clear Read
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear All Confirmation */}
      <AlertDialog open={isClearAllOpen} onOpenChange={setIsClearAllOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia><Trash2 className="text-destructive" /></AlertDialogMedia>
            <AlertDialogTitle>Clear all notifications?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all {allNotifications.length} notifications from
              your feed, including unread items.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setIsClearAllOpen(false);
                handleClearAll();
              }}
            >
              Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
