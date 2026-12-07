export interface GeminiGenerateOptions {
  prompt: string;
  systemInstruction?: string;
  thinking?: 'low' | 'medium';
}

export interface GeminiJsonOptions<T> {
  prompt: string;
  systemInstruction?: string;
  responseSchema: Record<string, unknown>;
  validate: (data: unknown) => data is T;
}

export interface GeminiChatMessage {
  role: 'user' | 'model';
  text: string;
}

/**
 * Calls the server-side Gemini proxy for text/markdown generation.
 * Throws a user-friendly Error on failure so callers can show a toast with Retry.
 */
export async function generateGeminiText(options: GeminiGenerateOptions): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/gemini/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
  } catch {
    throw new Error('Could not reach the PrepOS server. Check your connection and retry.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : `Gemini request failed (${response.status}).`
    );
  }

  if (typeof payload.text !== 'string' || !payload.text.trim()) {
    throw new Error('Gemini returned an empty response. Please retry.');
  }
  return payload.text;
}

/**
 * Calls the server-side Gemini proxy for strict schema-backed JSON generation
 * and validates the returned payload with the caller's type guard.
 */
export async function generateGeminiJson<T>(options: GeminiJsonOptions<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/gemini/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: options.prompt,
        systemInstruction: options.systemInstruction,
        responseSchema: options.responseSchema,
      }),
    });
  } catch {
    throw new Error('Could not reach the PrepOS server. Check your connection and retry.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : `Gemini JSON request failed (${response.status}).`
    );
  }

  if (!options.validate(payload.data)) {
    throw new Error('Gemini returned data that did not match the expected structure. Please retry.');
  }
  return payload.data;
}

/**
 * Multi-turn Gemini chat call via the server-side proxy.
 */
export async function sendGeminiChat(options: {
  messages: GeminiChatMessage[];
  systemInstruction?: string;
  responseSchema?: Record<string, unknown>;
}): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/gemini/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
  } catch {
    throw new Error('Could not reach the PrepOS server. Check your connection and retry.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : `Gemini chat failed (${response.status}).`
    );
  }

  if (typeof payload.text !== 'string' || !payload.text.trim()) {
    throw new Error('Gemini returned an empty reply. Please retry.');
  }
  return payload.text;
}
