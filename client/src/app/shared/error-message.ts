export function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const details = error as { status?: unknown; error?: unknown; message?: unknown; name?: unknown };
    const body = details.error;
    const responseMessage = typeof body === 'string'
      ? body.trim()
      : body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
        ? body.message
        : '';
    if (responseMessage) return responseMessage;
    if (
      details.status === 0
      || details.status === 502
      || details.status === 503
      || (details.name === 'TypeError' && details.message === 'Failed to fetch')
    ) {
      return 'Cannot reach the API. Start the app with `npm.cmd run dev` and check the local server configuration.';
    }
    if (typeof details.message === 'string' && details.message) return details.message;
  }
  return fallback;
}
