import 'dotenv/config'
import path from 'node:path'

function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

const maxAudioMb = positiveNumber(process.env.MAX_AUDIO_MB, 24)

const retiredGroqLlmModels: Record<string, string> = {
  'llama-3.3-70b-versatile': 'openai/gpt-oss-120b',
  'llama-3.1-8b-instant': 'openai/gpt-oss-20b',
}

const configuredGroqLlmModel =
  process.env.GROQ_LLM_MODEL?.trim() || 'openai/gpt-oss-120b'

export const config = {
  port: positiveNumber(process.env.PORT, 3001),
  host: process.env.HOST?.trim() || '127.0.0.1',
  groqApiKey: (process.env.GROQ_API_KEY ?? '').trim(),
  groqWhisperModel:
    process.env.GROQ_WHISPER_MODEL?.trim() || 'whisper-large-v3-turbo',
  groqLlmModel:
    retiredGroqLlmModels[configuredGroqLlmModel] ?? configuredGroqLlmModel,
  groqBaseUrl: (
    process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1'
  ).replace(/\/+$/, ''),
  groqTimeoutMs: positiveNumber(process.env.GROQ_TIMEOUT_MS, 300_000),
  databasePath: path.resolve(
    process.env.DATABASE_PATH?.trim() || './data/app.db'
  ),
  maxAudioMb,
} as const

export const maxAudioBytes = Math.floor(config.maxAudioMb * 1024 * 1024)
