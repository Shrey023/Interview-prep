import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini rate limit reached. Wait a moment and retry.',
    };
  }
  if (raw.includes('not configured')) {
    return { status: 500, message: raw };
  }
  return {
    status: 500,
    message: raw || 'Gemini request failed unexpectedly.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: DEFAULT_MODEL });
  });

  // Text / Markdown generation endpoint
  app.post('/api/gemini/generate', async (req, res) => {
    try {
      const { prompt, systemInstruction, thinking } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: DEFAULT_MODEL,
        contents: prompt,
        config: {
          ...(typeof systemInstruction === 'string' && systemInstruction.trim()
            ? { systemInstruction }
            : {}),
          thinkingConfig: {
            thinkingLevel:
              thinking === 'medium' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
          },
        },
      });

      const text = response.text ?? '';
      if (!text.trim()) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please retry.' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Strict structured JSON generation endpoint (uses responseSchema)
  app.post('/api/gemini/json', async (req, res) => {
    try {
      const { prompt, systemInstruction, responseSchema } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }
      if (!responseSchema || typeof responseSchema !== 'object') {
        res.status(400).json({ error: 'responseSchema object is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: DEFAULT_MODEL,
        contents: prompt,
        config: {
          ...(typeof systemInstruction === 'string' && systemInstruction.trim()
            ? { systemInstruction }
            : {}),
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty JSON payload.' });
        return;
      }

      let data: unknown;
      try {
        data = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Gemini response was not valid JSON. Please retry.' });
        return;
      }

      res.json({ data });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Multi-turn chat endpoint (for Mock Interviewer & Copilot)
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const { messages, systemInstruction, responseSchema } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Messages array is required.' });
        return;
      }

      const contents = messages
        .filter(
          (m): m is { role: 'user' | 'model'; text: string } =>
            m &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .map((m) => ({
          role: m.role,
          parts: [{ text: m.text }],
        }));

      if (contents.length === 0) {
        res.status(400).json({ error: 'At least one valid message is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: DEFAULT_MODEL,
        contents,
        config: {
          ...(typeof systemInstruction === 'string' && systemInstruction.trim()
            ? { systemInstruction }
            : {}),
          ...(responseSchema && typeof responseSchema === 'object'
            ? { responseMimeType: 'application/json', responseSchema }
            : {}),
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'Gemini returned an empty reply.' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PrepOS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
