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
      return `${provider}: ${message}`;
    }
  } catch {
    // not JSON
  }

  if (/not found for account|404/i.test(text)) {
    return `${provider}: model not available on your account. Pick a different model in Settings.`;
  }

  return text.length > 280 ? `${text.slice(0, 280)}…` : text;
}
