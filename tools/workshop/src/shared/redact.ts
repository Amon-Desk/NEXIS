/**
 * Redacts credentials, tokens, connection strings, and secret env values
 * before logs are displayed in the UI, saved to disk, or copied to clipboard.
 */

const SECRET_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  // Key=Value env secrets (never match NEXT_PUBLIC_SUPABASE_URL= or MEDIA_BASE_URL= unless key-bearing)
  {
    pattern:
      /\b([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|SERVICE_ROLE_KEY|API_KEY|AUTH_KEY|INVITE_CODE|WEBHOOK_URL)[A-Z0-9_]*)\s*([=:])\s*["']?([^\s"'`]{4,})["']?/gi,
    replacement: "$1$2[REDACTED]",
  },
  // Authorization headers / Bearer tokens
  {
    pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
    replacement: "$1 [REDACTED]",
  },
  // JWT tokens (3 base64url segments starting with eyJ)
  {
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replacement: "[REDACTED_JWT]",
  },
  // Database / service connection strings with credentials
  {
    pattern:
      /\b((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss|amqp):\/\/)([^\s/@:]+):([^\s/@]+)@/gi,
    replacement: "$1[REDACTED_USER]:[REDACTED_PASS]@",
  },
  // Supabase / Cloudflare / OpenAI / Anthropic style API keys
  {
    pattern: /\b(sb_secret_[A-Za-z0-9_-]{12,}|sbp_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9_-]{16,}|cfut_[A-Za-z0-9_-]{16,})\b/g,
    replacement: "[REDACTED_KEY]",
  },
  // URL query tokens
  {
    pattern: /([?&](?:apikey|api_key|token|access_token|secret|key|sig)=)([^&\s]+)/gi,
    replacement: "$1[REDACTED]",
  },
];

export function redactSensitiveText(
  input: string,
  extraSecretNeedles: readonly string[] = [],
): string {
  if (!input) return "";
  let output = input;

  for (const needle of extraSecretNeedles) {
    if (needle && needle.length >= 6) {
      output = output.split(needle).join("[REDACTED]");
    }
  }

  for (const { pattern, replacement } of SECRET_PATTERNS) {
    output = output.replace(pattern, replacement);
  }

  return output;
}
