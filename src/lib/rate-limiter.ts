/** Token bucket rate limiter for API request throttling. */
export class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  private readonly maxTokens: number;
  private readonly refillRate: number; // tokens per second

  constructor(maxTokens = 18, refillRate = 18) {
    this.maxTokens = maxTokens;
    this.refillRate = refillRate;
    this.tokens = maxTokens;
    this.lastRefill = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.maxTokens, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;
  }

  /** Wait until a token is available, then consume it. */
  async acquire(): Promise<void> {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }

    // Calculate wait time for next token
    const deficit = 1 - this.tokens;
    const waitMs = (deficit / this.refillRate) * 1000;

    await new Promise((resolve) => setTimeout(resolve, waitMs));

    this.refill();
    this.tokens -= 1;
  }
}

/** Singleton rate limiter for Geonorge API (stays under 20 req/s limit). */
export const geonorgeLimiter = new RateLimiter(18, 18);
