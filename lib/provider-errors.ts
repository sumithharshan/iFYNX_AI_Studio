export function parseProviderError(raw: string, provider: string): string {
  const text = raw.trim();
  if (!text) return `${provider} request failed.`;

  try {
    const json = JSON.parse(text) as { error?: { message?: string; type?: string }; message?: string };
    const message = json.error?.message || json.message;
    if (message) {
      if (/not found for account|function.*not found/i.test(message)) {
        return `${provider}: model not available on your account. Pick a different model in Settings or refresh available models.`;
      }
      if (/invalid.*api.*key|authentication|unauthorized/i.test(message)) {
        return `${provider}: invalid API key. Check Settings or api-keys.local.md.`;
      }
      if (/rate limit|quota|too many requests/i.test(message)) {
        return `${provider}: rate limit or quota exceeded. Try again later or switch provider.`;
      }
      return `${provider}: request failed. Check the selected model and account permissions.`;
    }
  } catch {
    // not JSON
  }

  if (/not found for account|404/i.test(text)) {
    return `${provider}: model not available on your account. Pick a different model in Settings.`;
  }

  if (/rate limit|quota|429/i.test(text)) return `${provider}: rate limit or quota exceeded.`;
  if (/unauthorized|authentication|401/i.test(text)) return `${provider}: check the configured API key.`;
  return `${provider}: provider request failed.`;
}
