function allowedOrigins() {
  return (process.env.GAUNTLET_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function corsHeaders(origin?: string | null): HeadersInit {
  const allowed = origin ? allowedOrigins().includes(origin) : false;
  return {
    ...(allowed && origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Retell-Signature",
  };
}
