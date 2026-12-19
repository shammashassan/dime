import { cache } from "react";
import { requireApprovedUser, requirePageAuth } from "@/lib/auth-guard";
import { FinancialScope } from "@/types/scope";

/**
 * Live financial scope for Server Actions & Route Handlers.
 */
export const getFinancialScope = cache(async (): Promise<FinancialScope> => {
  const session = await requireApprovedUser();
  const activeOrgId = (session.session as { activeOrganizationId?: string | null }).activeOrganizationId || null;

  return {
    type: activeOrgId ? "organization" : "personal",
    userId: session.user.id,
    organizationId: activeOrgId,
    isPersonal: !activeOrgId,
    isOrganization: !!activeOrgId,
  };
});

/**
 * Private-cached financial scope for Server Components & Pages.
 */
export const getPrivateFinancialScope = cache(async (): Promise<FinancialScope> => {
  const session = await requirePageAuth();
  const activeOrgId = (session.session as { activeOrganizationId?: string | null }).activeOrganizationId || null;

  return {
    type: activeOrgId ? "organization" : "personal",
    userId: session.user.id,
    organizationId: activeOrgId,
    isPersonal: !activeOrgId,
    isOrganization: !!activeOrgId,
  };
});

export function getScopeFilter(scope: FinancialScope) {
  if (scope.isOrganization) {
    return { organizationId: scope.organizationId };
  }
  return {
    userId: scope.userId,
    $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
  };
}

export function buildScopedQuery(
  scopeFilter: Record<string, unknown>,
  customQuery: Record<string, unknown> = {}
): Record<string, unknown> {
  const { $or: scopeOr, ...scopeRest } = scopeFilter
  const { $or: customOr, ...customRest } = customQuery

  const base = { ...scopeRest, ...customRest }

  if (scopeOr && customOr) {
    return {
      ...base,
      $and: [{ $or: scopeOr }, { $or: customOr }],
    }
  }

  if (scopeOr) {
    return { ...base, $or: scopeOr }
  }

  if (customOr) {
    return { ...base, $or: customOr }
  }

  return base
}


