export class BlockchainIQError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = "BlockchainIQError";
    this.code = code;
    this.status = status;
  }
}

export const paymentRequiredError = (path: string) =>
  new BlockchainIQError(
    "PAYMENT_REQUIRED",
    `Resource ${path} requires an x402 payment, but no payer is configured. ` +
      "Set EVM_PRIVATE_KEY (a Base wallet holding USDC) to enable paid calls.",
    402,
  );

export const unavailableError = (path: string, status: number) =>
  new BlockchainIQError(
    "UPSTREAM_UNAVAILABLE",
    `Blockchain IQ returned ${status} for ${path}. The data may be missing or stale; retry later.`,
    status,
  );

export const timeoutError = (path: string, ms: number) =>
  new BlockchainIQError("TIMEOUT", `Request to ${path} timed out after ${ms} ms.`);

export const malformedError = (path: string, detail: string) =>
  new BlockchainIQError("MALFORMED_RESPONSE", `Malformed response from ${path}: ${detail}`);
