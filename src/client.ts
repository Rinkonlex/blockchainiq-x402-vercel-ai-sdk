import {
  BlockchainIQError,
  malformedError,
  paymentRequiredError,
  timeoutError,
  unavailableError,
} from "./errors.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ClientOptions {
  baseUrl?: string;
  /** Fetch used for unpaid/free requests. Defaults to global fetch. */
  fetchImpl?: FetchLike;
  /**
   * Fetch that transparently pays x402 challenges (HTTP 402) and retries.
   * Build one with createPaidFetch(). When absent, paid resources raise
   * PAYMENT_REQUIRED instead of silently failing.
   */
  paidFetch?: FetchLike;
  timeoutMs?: number;
  maxRetries?: number;
}

const DEFAULT_BASE_URL = "https://www.blockchainiq.co";

/**
 * Build an x402-paying fetch for Base USDC using the official x402 v2 client.
 * The private key is read from the environment by the caller and never logged.
 */
export async function createPaidFetch(privateKey: `0x${string}`): Promise<FetchLike> {
  const [{ wrapFetchWithPayment, x402Client }, { ExactEvmScheme }, { privateKeyToAccount }] =
    await Promise.all([
      import("@x402/fetch"),
      import("@x402/evm/exact/client"),
      import("viem/accounts"),
    ]);
  const account = privateKeyToAccount(privateKey);
  const client = new x402Client().register("eip155:8453", new ExactEvmScheme(account));
  return wrapFetchWithPayment(fetch, client) as FetchLike;
}

export class BlockchainIQClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly paidFetch?: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(options: ClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.fetchImpl = options.fetchImpl ?? (fetch as FetchLike);
    this.paidFetch = options.paidFetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
  }

  /** GET a resource, paying the x402 challenge when a payer is configured. */
  async get<T = unknown>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.request(url, path);
        return await this.parse<T>(response, path);
      } catch (error) {
        lastError = error;
        const retryable =
          error instanceof BlockchainIQError &&
          (error.code === "UPSTREAM_UNAVAILABLE" || error.code === "TIMEOUT");
        if (!retryable || attempt === this.maxRetries) throw error;
        await sleep(250 * (attempt + 1));
      }
    }
    throw lastError;
  }

  private async request(url: string, path: string): Promise<Response> {
    const doFetch = async (impl: FetchLike): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        return await impl(url, { signal: controller.signal });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          throw timeoutError(path, this.timeoutMs);
        }
        throw new BlockchainIQError(
          "NETWORK_ERROR",
          `Network error calling ${path}: ${error instanceof Error ? error.message : String(error)}`,
        );
      } finally {
        clearTimeout(timer);
      }
    };

    const first = await doFetch(this.fetchImpl);
    if (first.status !== 402) return first;

    // HTTP 402: the resource is paid. Retry through the x402-paying fetch.
    if (!this.paidFetch) throw paymentRequiredError(path);
    const paid = await doFetch(this.paidFetch);
    if (paid.status === 402) {
      throw new BlockchainIQError(
        "PAYMENT_FAILED",
        `x402 payment for ${path} was not accepted. Check the wallet holds enough Base USDC.`,
        402,
      );
    }
    return paid;
  }

  private async parse<T>(response: Response, path: string): Promise<T> {
    if (response.status === 503 || response.status >= 500) {
      throw unavailableError(path, response.status);
    }
    if (!response.ok) {
      throw new BlockchainIQError(
        "HTTP_ERROR",
        `Blockchain IQ returned ${response.status} for ${path}.`,
        response.status,
      );
    }
    const text = await response.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw malformedError(path, "body is not valid JSON");
    }
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
