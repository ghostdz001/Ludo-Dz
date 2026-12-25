/**
 * Phase 3.8 — split payment across the two wallets.
 *
 * The shop spends the LOCAL wallet first (offline, instant), then
 * the ONLINE wallet for the remainder (server-side deduction via
 * `wallet:spend`). Returns null when the combined balance cannot
 * cover the price, so nothing is charged.
 */
export interface PaymentPlan {
  localPart: number;
  onlinePart: number;
}

export function planPayment(local: number, online: number, price: number): PaymentPlan | null {
  const safeLocal = Math.max(0, Math.floor(local) || 0);
  const safeOnline = Math.max(0, Math.floor(online) || 0);
  const safePrice = Math.max(0, Math.floor(price) || 0);
  if (safePrice === 0) return { localPart: 0, onlinePart: 0 };
  if (safeLocal >= safePrice) return { localPart: safePrice, onlinePart: 0 };
  if (safeLocal + safeOnline >= safePrice) {
    return { localPart: safeLocal, onlinePart: safePrice - safeLocal };
  }
  return null;
}
