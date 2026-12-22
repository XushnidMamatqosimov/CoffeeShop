import { PaymentMethod, PaymentStatus } from "../enums/paymentEnum";

// All demo providers share a deterministic simulator; no gateway is contacted.
const simulateOutcome = (outcome: "SUCCESS" | "FAILURE"): PaymentStatus =>
  outcome === "SUCCESS" ? PaymentStatus.PAID : PaymentStatus.FAILED;
const providers: Record<PaymentMethod, typeof simulateOutcome> = {
  [PaymentMethod.CARD]: simulateOutcome,
  [PaymentMethod.PAYCO]: simulateOutcome,
  [PaymentMethod.KAKAO_PAY]: simulateOutcome,
};
export function simulatePayment(method: PaymentMethod, outcome: "SUCCESS" | "FAILURE"): PaymentStatus {
  return providers[method](outcome);
}
