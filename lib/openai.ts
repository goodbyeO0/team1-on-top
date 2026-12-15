import OpenAI from "openai";

// Server-only: import this from route handlers / server code, never from client components.

let client: OpenAI | null = null;

/** Returns null when OPENAI_API_KEY is not set so manual reporting keeps working. */
export function getOpenAI(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  client ??= new OpenAI({ apiKey });
  return client;
}

/** Model is configured, not hard-coded. Returns null when unset. */
export function getOpenAIModel(): string | null {
  return process.env.OPENAI_MODEL || null;
}
