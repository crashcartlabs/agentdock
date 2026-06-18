const SECRET_PATTERNS = [
  /adk_[A-Za-z0-9_-]{20,}/g,
  /(Authorization:\s*Bearer\s+)[^\s]+/gi,
  /(password\s*[:=]\s*)[^\s,}]+/gi,
  /(token\s*[:=]\s*)[^\s,}]+/gi,
  /(api[_-]?key\s*[:=]\s*)[^\s,}]+/gi,
  /(secret\s*[:=]\s*)[^\s,}]+/gi
];

export function redactSecrets(value: unknown): unknown {
  if (typeof value === "string") {
    return SECRET_PATTERNS.reduce((text, pattern) => text.replace(pattern, "$1[REDACTED]"), value);
  }
  if (Array.isArray(value)) return value.map((item) => redactSecrets(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nested]) => [
        key,
        /token|password|secret|key/i.test(key) ? "[REDACTED]" : redactSecrets(nested)
      ])
    );
  }
  return value;
}
