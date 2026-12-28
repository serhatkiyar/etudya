import { apiClient } from "@/api/axios";
import type {
  BillingInterval,
  BillingMeOut,
  BillingPlansOut,
  CheckoutOut,
  PortalOut,
} from "@/types";

export async function getBillingPlans(): Promise<BillingPlansOut> {
  const { data } = await apiClient.get<BillingPlansOut>("/billing/plans");
  return data;
}

export async function getBillingMe(): Promise<BillingMeOut> {
  const { data } = await apiClient.get<BillingMeOut>("/billing/me");
  return data;
}

export async function createBillingCheckout(
  interval: BillingInterval
): Promise<CheckoutOut> {
  const { data } = await apiClient.post<CheckoutOut>("/billing/checkout", {
    interval,
  });
  return data;
}

export async function syncBillingCheckout(
  checkoutId: string
): Promise<BillingMeOut> {
  const { data } = await apiClient.post<BillingMeOut>("/billing/checkout/sync", {
    checkout_id: checkoutId,
  });
  return data;
}

export async function createBillingPortal(): Promise<PortalOut> {
  const { data } = await apiClient.post<PortalOut>("/billing/portal");
  return data;
}
