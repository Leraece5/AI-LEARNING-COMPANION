import { config } from './config.js'
import { GroqRequestError, MissingGroqKeyError } from './groq.js'

const BATCH_SIZE = 12

interface GroqChatResponse {
  choices?: Array<{
    message?: {
      content?: unknown
    }
  }>
  error?: {
    message?: unknown
  }
}

function buildSystemPrompt(targetLanguage: string): string {
  return [
    'Tu es un traducteur technique.',
    `Traduis chaque segment fourni en ${targetLanguage} en conservant le sens technique exact.`,
    'Réponds uniquement avec un objet JSON valide de la forme {"translations":["...","..."]}.',
    "Le tableau doit contenir exactement le même nombre d'éléments que l'entrée, dans le même ordre.",
    'Ne fusionne pas les segments et n’ajoute aucun commentaire.',
  ].join(' ')
}

async function translateBatch(
  texts: string[],
  targetLanguage: string
): Promise<string[]> {
  if (!config.groqApiKey) {
    throw new MissingGroqKeyError()
  }

  let response: Response
  try {
    response = await fetch(`${config.groqBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.groqLlmModel,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildSystemPrompt(targetLanguage) },
          {
            role: 'user',
            content: JSON.stringify({ segments: texts }),
          },
        ],
      }),
      signal: AbortSignal.timeout(config.groqTimeoutMs),
    })
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    throw new GroqRequestError(
      timedOut ? 504 : 502,
      timedOut
        ? 'Groq n’a pas répondu à temps. Réessayez.'
        : 'Groq injoignable. Vérifiez la connexion réseau.'
    )
  }

  if (!response.ok) {
    let detail = ''
    try {
      const body = (await response.json()) as GroqChatResponse
      if (typeof body.error?.message === 'string') {
        detail = body.error.message
      }
    } catch {
      detail = ''
    }

    if (response.status === 401 || response.status === 403) {
      throw new GroqRequestError(502, 'Clé Groq invalide ou refusée par Groq.')
    }
    if (response.status === 429) {
      throw new GroqRequestError(
        429,
        'Quota Groq atteint. Attendez un peu puis réessayez.'
      )
    }
    if (response.status === 404) {
      throw new GroqRequestError(
        502,
        `Modèle de traduction Groq indisponible (« ${config.groqLlmModel} »). Vérifiez GROQ_LLM_MODEL dans backend/.env.`
      )
    }

    throw new GroqRequestError(
      502,
      detail
        ? `Traduction Groq impossible : ${detail}`
        : `Traduction Groq impossible (HTTP ${response.status}).`
    )
  }

  let payload: GroqChatResponse
  try {
    payload = (await response.json()) as GroqChatResponse
  } catch {
    throw new GroqRequestError(502, 'Réponse Groq illisible.')
  }

  const content = payload.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new GroqRequestError(502, 'Groq n’a renvoyé aucune traduction.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new GroqRequestError(502, 'Réponse de traduction illisible.')
  }

  const translations = (parsed as { translations?: unknown }).translations
  if (
    !Array.isArray(translations) ||
    translations.length !== texts.length ||
    translations.some(value => typeof value !== 'string')
  ) {
    throw new GroqRequestError(
      502,
      'Traduction Groq incomplète. Réessayez.'
    )
  }

  return translations.map(value => String(value).trim())
}

export async function translateWithGroq(
  texts: string[],
  targetLanguage: string
): Promise<string[]> {
  if (texts.length === 0) return []

  const translations: string[] = []
  for (let index = 0; index < texts.length; index += BATCH_SIZE) {
    const batch = texts.slice(index, index + BATCH_SIZE)
    translations.push(...(await translateBatch(batch, targetLanguage)))
  }
  return translations
}
