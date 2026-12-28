import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createBillingCheckout,
  createBillingPortal,
  getBillingMe,
  getBillingPlans,
  syncBillingCheckout,
} from "@/api/billing";
import type { BillingInterval } from "@/types";

export const BILLING_KEYS = {
  plans: ["billing", "plans"] as const,
  me: ["billing", "me"] as const,
};

export function useBillingPlans() {
  return useQuery({
    queryKey: BILLING_KEYS.plans,
    queryFn: getBillingPlans,
    staleTime: 60_000,
  });
}

export function useBillingMe(enabled = true) {
  return useQuery({
    queryKey: BILLING_KEYS.me,
    queryFn: getBillingMe,
    enabled,
    staleTime: 30_000,
  });
}

export function useCreateCheckout() {
  return useMutation({
    mutationFn: (interval: BillingInterval) => createBillingCheckout(interval),
  });
}

export function useSyncCheckout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (checkoutId: string) => syncBillingCheckout(checkoutId),
    onSuccess: (data) => {
      qc.setQueryData(BILLING_KEYS.me, data);
      qc.invalidateQueries({ queryKey: ["tutor", "me"] });
    },
  });
}

export function useOpenBillingPortal() {
  return useMutation({
    mutationFn: () => createBillingPortal(),
  });
}
