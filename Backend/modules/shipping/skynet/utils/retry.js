/**
 * Exponential backoff retry helper ONLY for safe, idempotent operations
 * (e.g., Tracking Download, Download Price, GetShipmentNobyReferences, WSDL health checks).
 *
 * CRITICAL: NEVER use this helper to automatically retry uncertain shipment creation
 * (UploadBooking / UploadCMawbWithLabelToServer / FinaliseShipment) when a network
 * timeout occurs after request transmission.
 */
export const withSafeRetry = async (
  fn,
  {
    maxAttempts = 3,
    baseDelayMs = 500,
    maxDelayMs = 8000,
    shouldRetry = (err) => Boolean(err?.retryable && !err?.uncertainOutcome),
    onRetry = null,
  } = {}
) => {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !shouldRetry(err, attempt)) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 150);
      const delayMs = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1) + jitter);
      if (typeof onRetry === "function") {
        onRetry({ attempt, nextAttempt: attempt + 1, delayMs, error: err });
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
};

export const computeNextBackoffDate = (attempts, baseSeconds = 30, maxSeconds = 1800) => {
  const exp = Math.min(maxSeconds, baseSeconds * Math.pow(2, Math.max(0, attempts - 1)));
  const jitter = Math.floor(Math.random() * 10);
  return new Date(Date.now() + (exp + jitter) * 1000);
};

