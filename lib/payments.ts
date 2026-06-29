/**
 * Payment abstraction. The mock provider lets the whole purchase flow run
 * end-to-end with no external keys (great for the demo and CI). Drop in a real
 * provider by implementing PaymentProvider and selecting it in getPaymentProvider().
 */

export interface CaptureArgs {
  amountCents: number;
  currency?: string;
  /** A client token; "tok_fail" forces a decline so you can demo the failure path. */
  token?: string;
  reference: string;
}

export interface CaptureResult {
  status: "succeeded" | "failed";
  ref: string;
}

export interface RefundArgs {
  amountCents: number;
  reference: string;
}

export interface RefundResult {
  status: "succeeded" | "failed";
}

export interface PaymentProvider {
  readonly name: string;
  capture(args: CaptureArgs): Promise<CaptureResult>;
  refund(args: RefundArgs): Promise<RefundResult>;
}

class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";
  async capture(args: CaptureArgs): Promise<CaptureResult> {
    // simulate a little network latency
    await new Promise((r) => setTimeout(r, 15));
    if (args.token === "tok_fail") {
      return { status: "failed", ref: `mock_decline_${args.reference}` };
    }
    return { status: "succeeded", ref: `mock_${args.reference}` };
  }

  async refund(args: RefundArgs): Promise<RefundResult> {
    await new Promise((r) => setTimeout(r, 15));
    return { status: "succeeded" };
  }
}

/**
 * Example of where a real Stripe adapter would go. Left as a documented stub so
 * the platform is provider-agnostic without pulling in the SDK for the demo:
 *
 *   class StripeProvider implements PaymentProvider {
 *     readonly name = "stripe";
 *     async capture({ amountCents, currency, reference }: CaptureArgs) {
 *       const pi = await stripe.paymentIntents.create({
 *         amount: amountCents, currency: currency ?? "usd",
 *         confirm: true, metadata: { reference },
 *       });
 *       return { status: pi.status === "succeeded" ? "succeeded" : "failed", ref: pi.id };
 *     }
 *   }
 */

let provider: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (!provider) {
    // if (process.env.STRIPE_SECRET_KEY) provider = new StripeProvider();
    provider = new MockPaymentProvider();
  }
  return provider;
}
