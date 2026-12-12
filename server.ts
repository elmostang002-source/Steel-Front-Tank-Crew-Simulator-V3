import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// speechMetadata and speechConfig require v1beta on @google/genai 3.x
const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ttsAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ALLOWED_ROLES = new Set(['commander', 'gunner', 'loader', 'driver', 'radio'] as const);
type CrewRole = 'commander' | 'gunner' | 'loader' | 'driver' | 'radio';

const VOICE_BY_ROLE: Record<CrewRole, 'Charon' | 'Fenrir' | 'Puck'> = {
  commander: 'Charon',
  gunner: 'Fenrir',
  loader: 'Puck',
  driver: 'Fenrir',
  radio: 'Puck',
};

const MAX_CACHE_ENTRIES = 260;
const wavCache = new Map<string, Buffer>();
const inflightTts = new Map<string, Promise<Buffer>>();
let quotaBlockedUntil = 0;
let quotaWarnedUntil = 0;

function extractRetrySeconds(err: unknown): number {
  const raw = err instanceof Error ? err.message : String(err || '');
  const match = raw.match(/retryDelay["']?\s*[:=]\s*["']?(\d+)s/i) || raw.match(/retry in\s+(\d+)/i);
  const parsed = match ? Number(match[1]) : 300;
  return Math.max(60, Math.min(1800, Number.isFinite(parsed) ? parsed : 300));
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const status = typeof (err as { status?: unknown })?.status === 'number' ? (err as { status: number }).status : 0;
  return status === 429 || raw.includes('"code":429') || raw.includes('RESOURCE_EXHAUSTED');
}

function setCachedWav(key: string, buf: Buffer): void {
  if (wavCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = wavCache.keys().next().value;
    if (oldest !== undefined) wavCache.delete(oldest);
  }
  wavCache.set(key, buf);
}

async function synthesizeCrewWav(text: string, faction: 0 | 1, role: CrewRole): Promise<Buffer> {
  if (!ttsAi) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const voiceName = VOICE_BY_ROLE[role] || 'Charon';
  const cacheKey = `${faction}|${voiceName}|${text}`;
  const cached = wavCache.get(cacheKey);
  if (cached) {
    // Refresh recency
    wavCache.delete(cacheKey);
    wavCache.set(cacheKey, cached);
    return cached;
  }

  const now = Date.now();
  if (now < quotaBlockedUntil) {
    const quotaErr = new Error('TTS quota cooldown active') as Error & { status?: number; retryAfterSec?: number };
    quotaErr.status = 429;
    quotaErr.retryAfterSec = Math.max(15, Math.ceil((quotaBlockedUntil - now) / 1000));
    throw quotaErr;
  }

  const existing = inflightTts.get(cacheKey);
  if (existing) return existing;

  const style =
    role === 'radio'
      ? faction === 0
        ? 'Authentic WWII US battalion radio operator relaying crisp tactical headquarters orders over field radio: urgent, clear human voice, never robotic.'
        : 'Authentic WWII German Wehrmacht Funker relaying tactical headquarters orders in crisp military German over field radio: urgent, grounded human voice, never robotic.'
      : faction === 0
        ? 'Authentic WWII US armored tank crewman speaking over intercom radio: crisp, urgent, natural human voice with realistic breath and urgency, never robotic.'
        : 'Authentic WWII German Wehrmacht tank crewman speaking crisp military German over tank radio: urgent, grounded human voice with natural cadence, never robotic.';

  const promise = (async () => {
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName,
            },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('TTS model returned no audio payload.');
    }
    const wavBuf = Buffer.from(base64Audio, 'base64');
    setCachedWav(cacheKey, wavBuf);
    return wavBuf;
  })();

  inflightTts.set(cacheKey, promise);
  try {
    return await promise;
  } catch (err) {
    if (isQuotaError(err)) {
      const retrySec = extractRetrySeconds(err);
      quotaBlockedUntil = Date.now() + retrySec * 1000;
      const quotaErr = new Error('TTS quota exhausted') as Error & { status?: number; retryAfterSec?: number };
      quotaErr.status = 429;
      quotaErr.retryAfterSec = retrySec;
      throw quotaErr;
    }
    throw err;
  } finally {
    inflightTts.delete(cacheKey);
  }
}

async function createServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8kb' }));

  app.post('/api/tts', async (req, res) => {
    try {
      const body = req.body as { text?: unknown; faction?: unknown; role?: unknown } | undefined;
      const rawText = typeof body?.text === 'string' ? body.text.trim().replace(/\s+/g, ' ') : '';
      if (!rawText || rawText.length > 220) {
        res.status(400).json({ error: 'Invalid text payload (1-220 chars required).' });
        return;
      }
      const faction: 0 | 1 = body?.faction === 1 ? 1 : 0;
      const rawRole = typeof body?.role === 'string' ? body.role : 'commander';
      const role: CrewRole = ALLOWED_ROLES.has(rawRole as CrewRole) ? (rawRole as CrewRole) : 'commander';

      if (!ttsAi) {
        res.status(503).json({ error: 'Voice synthesis unavailable: GEMINI_API_KEY missing.' });
        return;
      }

      const wav = await synthesizeCrewWav(rawText, faction, role);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(wav);
    } catch (err) {
      const status = typeof (err as { status?: unknown })?.status === 'number' ? (err as { status: number }).status : 502;
      const retryAfterSec =
        typeof (err as { retryAfterSec?: unknown })?.retryAfterSec === 'number'
          ? (err as { retryAfterSec: number }).retryAfterSec
          : 300;
      if (status === 429) {
        if (Date.now() > quotaWarnedUntil) {
          quotaWarnedUntil = Date.now() + retryAfterSec * 1000;
          console.warn(`[TTS] Free-tier rate limit reached; pausing synthesis for ${retryAfterSec}s.`);
        }
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({ error: 'Radio voice synthesis temporarily rate-limited.', retryAfterSec });
        return;
      }
      const message = err instanceof Error ? err.message : 'TTS synthesis failed.';
      console.warn('[TTS]', message);
      res.status(502).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Steel Front server listening on port ${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

void createServer();
