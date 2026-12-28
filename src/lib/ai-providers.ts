export type LlmProvider = 'gemini' | 'openai' | 'anthropic';

export type ProviderFailureReason =
  | 'free_tier_unavailable'
  | 'billing_or_credits'
  | 'rate_limit'
  | 'model_unavailable'
  | 'provider_overloaded'
  | 'invalid_key'
  | 'timeout'
  | 'other';

export interface ResolvedModel {
  eatherId: string;
  provider: LlmProvider;
  providerModel: string;
  temperature: number;
  supportsVision: boolean;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  images?: { mimeType: string; base64: string }[];
}

export interface ProviderAttemptSummary {
  provider: LlmProvider;
  model: string;
  status: number | null;
  reason: ProviderFailureReason;
  detail: string;
}

export class ProviderApiError extends Error {
  provider: LlmProvider;
  model: string;
  status: number | null;
  reason: ProviderFailureReason;

  constructor(params: {
    provider: LlmProvider;
    model: string;
    status: number | null;
    reason: ProviderFailureReason;
    message: string;
  }) {
    super(scrubSecrets(params.message));
    this.name = 'ProviderApiError';
    this.provider = params.provider;
    this.model = params.model;
    this.status = params.status;
    this.reason = params.reason;
  }
}

export class LlmNotConfiguredError extends Error {
  code = 'LLM_NOT_CONFIGURED';
  constructor() {
    super(
      'EATHER AI is temporarily unavailable because no AI provider API key is configured. Please add GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY in your server .env file and restart.'
    );
    this.name = 'LlmNotConfiguredError';
  }
}

export class AllProvidersFailedError extends Error {
  code = 'ALL_PROVIDERS_FAILED';
  attempts: ProviderAttemptSummary[];

  constructor(attempts: ProviderAttemptSummary[]) {
    super(buildFriendlyFallbackError(attempts));
    this.name = 'AllProvidersFailedError';
    this.attempts = attempts;
  }
}

export function scrubSecrets(text: string): string {
  let out = String(text || '');
  for (const envKey of ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY']) {
    const val = process.env[envKey];
    if (val && val.length > 6) {
      out = out.split(val).join('[REDACTED]');
    }
  }
  return out.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
}

export function classifyProviderError(
  provider: LlmProvider,
  status: number | null,
  rawBody: string
): ProviderFailureReason {
  const lower = (rawBody || '').toLowerCase();

  if (
    status === 403 &&
    (lower.includes('free tier') ||
      lower.includes('free_tier') ||
      lower.includes('billing') ||
      lower.includes('not available in your country'))
  ) {
    return 'free_tier_unavailable';
  }

  if (
    lower.includes('credit balance is too low') ||
    lower.includes('credit_balance_exhausted') ||
    lower.includes('insufficient_quota') ||
    lower.includes('no credits remaining') ||
    lower.includes('exceeded your current quota') ||
    status === 402
  ) {
    return 'billing_or_credits';
  }

  if (status === 401 || lower.includes('invalid api key') || lower.includes('api_key_invalid')) {
    return 'invalid_key';
  }

  if (status === 404 || lower.includes('no longer available') || lower.includes('model_not_found')) {
    return 'model_unavailable';
  }

  if (status === 429) return 'rate_limit';

  if (status === 500 || status === 502 || status === 503 || status === 504 || lower.includes('high demand')) {
    return 'provider_overloaded';
  }

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return 'timeout';
  }

  if (status === 403) return 'free_tier_unavailable';

  return 'other';
}

function summarizeReason(reason: ProviderFailureReason): string {
  switch (reason) {
    case 'free_tier_unavailable':
      return 'Free tier unavailable / billing required';
    case 'billing_or_credits':
      return 'Insufficient credits or quota exhausted';
    case 'rate_limit':
      return 'Rate limit reached';
    case 'model_unavailable':
      return 'Model deprecated or unavailable';
    case 'provider_overloaded':
      return 'Temporarily experiencing high demand';
    case 'invalid_key':
      return 'Invalid API key';
    case 'timeout':
      return 'Request timed out';
    default:
      return 'Provider error';
  }
}

function buildFriendlyFallbackError(attempts: ProviderAttemptSummary[]): string {
  if (attempts.length === 0) {
    return new LlmNotConfiguredError().message;
  }

  const byProvider = new Map<LlmProvider, ProviderAttemptSummary[]>();
  for (const a of attempts) {
    const arr = byProvider.get(a.provider) || [];
    arr.push(a);
    byProvider.set(a.provider, arr);
  }

  const labels: Record<LlmProvider, string> = {
    gemini: 'Gemini',
    openai: 'OpenAI',
    anthropic: 'Anthropic',
  };

  const reasons = Array.from(byProvider.entries()).map(([provider, list]) => {
    const picked =
      list.find((x) => x.reason === 'free_tier_unavailable') ||
      list.find((x) => x.reason === 'billing_or_credits') ||
      list.find((x) => x.reason === 'invalid_key') ||
      list[0];
    return `${labels[provider]}: ${summarizeReason(picked.reason)}`;
  });

  return `We couldn't get a reply right now because all configured AI providers are unavailable (${reasons.join('; ')}). Your message was kept and no free guest conversation slots were used — please check provider availability or try again in a moment.`;
}

// Short cooldowns for models that failed with persistent quota/deprecation/403 errors
const modelCooldowns = new Map<string, number>();
const COOLDOWN_MS: Partial<Record<ProviderFailureReason, number>> = {
  free_tier_unavailable: 5 * 60_000,
  billing_or_credits: 2 * 60_000,
  model_unavailable: 10 * 60_000,
  invalid_key: 5 * 60_000,
};

export function clearProviderCooldowns() {
  modelCooldowns.clear();
}

function cooldownKey(provider: LlmProvider, model: string): string {
  return `${provider}:${model}`;
}

function isOnCooldown(provider: LlmProvider, model: string): boolean {
  const until = modelCooldowns.get(cooldownKey(provider, model));
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldowns.delete(cooldownKey(provider, model));
    return false;
  }
  return true;
}

function markCooldown(provider: LlmProvider, model: string, reason: ProviderFailureReason) {
  const duration = COOLDOWN_MS[reason];
  if (duration) {
    modelCooldowns.set(cooldownKey(provider, model), Date.now() + duration);
  }
}

export function getConfiguredLlmProviders(): LlmProvider[] {
  const list: LlmProvider[] = [];
  if (process.env.GEMINI_API_KEY?.trim()) list.push('gemini');
  if (process.env.OPENAI_API_KEY?.trim()) list.push('openai');
  if (process.env.ANTHROPIC_API_KEY?.trim()) list.push('anthropic');
  return list;
}

export function isLlmConfigured(): boolean {
  return getConfiguredLlmProviders().length > 0;
}

const DEFAULT_MODEL_CANDIDATES: Record<
  LlmProvider,
  Record<string, { models: string[]; temp: number; vision: boolean }>
> = {
  gemini: {
    'eather-fast': {
      models: [
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
        'gemini-3.5-flash',
      ],
      temp: 0.6,
      vision: true,
    },
    'eather-smart': {
      models: [
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-3-flash-preview',
        'gemini-3.1-flash-lite',
      ],
      temp: 0.7,
      vision: true,
    },
    'eather-pro': {
      models: [
        'gemini-3.5-flash',
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
      ],
      temp: 0.5,
      vision: true,
    },
    'eather-reasoning': {
      models: [
        'gemini-3.5-flash',
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
      ],
      temp: 0.2,
      vision: true,
    },
    'eather-creative': {
      models: [
        'gemini-3.5-flash',
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
      ],
      temp: 0.95,
      vision: true,
    },
    'eather-vision': {
      models: [
        'gemini-3.5-flash',
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
      ],
      temp: 0.5,
      vision: true,
    },
  },
  openai: {
    'eather-fast': { models: ['gpt-4o-mini'], temp: 0.6, vision: true },
    'eather-smart': { models: ['gpt-4o', 'gpt-4o-mini'], temp: 0.7, vision: true },
    'eather-pro': { models: ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini'], temp: 0.5, vision: true },
    'eather-reasoning': { models: ['o3-mini', 'gpt-4o', 'gpt-4o-mini'], temp: 1.0, vision: false },
    'eather-creative': { models: ['gpt-4o', 'gpt-4o-mini'], temp: 0.95, vision: true },
    'eather-vision': { models: ['gpt-4o', 'gpt-4o-mini'], temp: 0.4, vision: true },
  },
  anthropic: {
    'eather-fast': { models: ['claude-3-5-haiku-latest'], temp: 0.6, vision: true },
    'eather-smart': {
      models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
      temp: 0.7,
      vision: true,
    },
    'eather-pro': {
      models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
      temp: 0.5,
      vision: true,
    },
    'eather-reasoning': {
      models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
      temp: 0.2,
      vision: true,
    },
    'eather-creative': {
      models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
      temp: 0.95,
      vision: true,
    },
    'eather-vision': {
      models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
      temp: 0.4,
      vision: true,
    },
  },
};

function getPreferredProviderOrder(eatherId: string): LlmProvider[] {
  if (eatherId === 'eather-reasoning') return ['openai', 'gemini', 'anthropic'];
  if (eatherId === 'eather-pro') return ['anthropic', 'gemini', 'openai'];
  return ['gemini', 'openai', 'anthropic'];
}

export function buildFallbackCandidates(
  eatherId: string,
  overrideTemp?: number,
  options?: { bypassCooldown?: boolean }
): ResolvedModel[] {
  const configured = getConfiguredLlmProviders();
  if (configured.length === 0) return [];

  const order = getPreferredProviderOrder(eatherId).filter((p) => configured.includes(p));
  const envOverrideKey = `EATHER_${eatherId.replace('eather-', '').toUpperCase()}_MODEL`;
  const envOverride = process.env[envOverrideKey]?.trim();

  const all: ResolvedModel[] = [];
  for (const provider of order) {
    const entry =
      DEFAULT_MODEL_CANDIDATES[provider][eatherId] ||
      DEFAULT_MODEL_CANDIDATES[provider]['eather-smart'];
    const models = [...entry.models];

    // Apply optional model override only when it plausibly matches the provider
    if (envOverride) {
      const matchesProvider =
        (provider === 'gemini' && /gemini|gemma/i.test(envOverride)) ||
        (provider === 'openai' && /^(gpt|o\d)/i.test(envOverride)) ||
        (provider === 'anthropic' && /claude/i.test(envOverride));
      if (matchesProvider) {
        const filtered = models.filter((m) => m !== envOverride);
        models.length = 0;
        models.push(envOverride, ...filtered);
      }
    }

    for (const providerModel of models) {
      all.push({
        eatherId,
        provider,
        providerModel,
        temperature: overrideTemp !== undefined ? overrideTemp : entry.temp,
        supportsVision: entry.vision,
      });
    }
  }

  if (options?.bypassCooldown) return all;

  const healthy = all.filter((c) => !isOnCooldown(c.provider, c.providerModel));
  // If every candidate is cooling down, still try them all so recovery is automatic
  return healthy.length > 0 ? healthy : all;
}

export function resolveModel(eatherId: string, overrideTemp?: number): ResolvedModel | null {
  const list = buildFallbackCandidates(eatherId, overrideTemp);
  return list[0] || null;
}

export interface StreamChunk {
  text?: string;
  done?: boolean;
  tokensIn?: number;
  tokensOut?: number;
  provider?: LlmProvider;
  providerModel?: string;
  fallbackUsed?: boolean;
  fallbackFrom?: LlmProvider[];
}

export interface FallbackStreamOptions {
  eatherId: string;
  systemPrompt: string;
  messages: ChatTurn[];
  temperature?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  bypassCooldown?: boolean;
  attemptTimeoutMs?: number;
}

function createAttemptSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Provider request timed out', 'TimeoutError'));
  }, timeoutMs);
  const onParentAbort = () => controller.abort(parentSignal?.reason);
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort(parentSignal.reason);
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

export async function* streamLlmWithFallback(
  opts: FallbackStreamOptions
): AsyncGenerator<StreamChunk> {
  const candidates = buildFallbackCandidates(opts.eatherId, opts.temperature, {
    bypassCooldown: opts.bypassCooldown,
  });

  if (candidates.length === 0) {
    throw new LlmNotConfiguredError();
  }

  const fetchFn = opts.fetchImpl || fetch;
  const timeoutMs = opts.attemptTimeoutMs ?? 15_000;
  const attempts: ProviderAttemptSummary[] = [];
  const failedProviders = new Set<LlmProvider>();
  const primaryProvider = candidates[0].provider;

  for (const candidate of candidates) {
    if (opts.signal?.aborted) return;

    // Skip remaining models of a provider that already failed with account-wide billing/key errors
    if (
      attempts.some(
        (a) =>
          a.provider === candidate.provider &&
          (a.reason === 'billing_or_credits' || a.reason === 'invalid_key')
      )
    ) {
      continue;
    }

    const { signal, cleanup } = createAttemptSignal(opts.signal, timeoutMs);
    let emittedText = false;

    try {
      for await (const chunk of streamSingleModel({
        model: candidate,
        systemPrompt: opts.systemPrompt,
        messages: opts.messages,
        signal,
        fetchFn,
      })) {
        if (chunk.text) {
          if (!emittedText) {
            emittedText = true;
            // Clear the initial-connection timeout once streaming begins
            cleanup();
            yield {
              provider: candidate.provider,
              providerModel: candidate.providerModel,
              fallbackUsed: candidate.provider !== primaryProvider || attempts.length > 0,
              fallbackFrom: Array.from(failedProviders),
            };
          }
          yield chunk;
        } else if (chunk.done) {
          yield {
            ...chunk,
            provider: candidate.provider,
            providerModel: candidate.providerModel,
            fallbackUsed: candidate.provider !== primaryProvider || attempts.length > 0,
            fallbackFrom: Array.from(failedProviders),
          };
        }
      }

      if (emittedText) return;

      // Empty response treated as soft failure so fallback can try next candidate
      const emptyErr = new ProviderApiError({
        provider: candidate.provider,
        model: candidate.providerModel,
        status: 200,
        reason: 'other',
        message: `${candidate.provider} returned an empty response.`,
      });
      attempts.push({
        provider: candidate.provider,
        model: candidate.providerModel,
        status: 200,
        reason: 'other',
        detail: emptyErr.message,
      });
      failedProviders.add(candidate.provider);
    } catch (err) {
      cleanup();
      if (opts.signal?.aborted) return;

      if (emittedText) {
        // Already streamed partial tokens to user; surface error rather than mixing providers mid-reply
        throw err instanceof ProviderApiError
          ? err
          : new ProviderApiError({
              provider: candidate.provider,
              model: candidate.providerModel,
              status: null,
              reason: 'other',
              message: err instanceof Error ? err.message : 'Streaming interrupted.',
            });
      }

      const apiErr =
        err instanceof ProviderApiError
          ? err
          : new ProviderApiError({
              provider: candidate.provider,
              model: candidate.providerModel,
              status: null,
              reason:
                (err as Error)?.name === 'TimeoutError'
                  ? 'timeout'
                  : classifyProviderError(
                      candidate.provider,
                      null,
                      err instanceof Error ? err.message : ''
                    ),
              message: err instanceof Error ? err.message : 'Connection failed.',
            });

      markCooldown(candidate.provider, candidate.providerModel, apiErr.reason);
      failedProviders.add(candidate.provider);
      attempts.push({
        provider: candidate.provider,
        model: candidate.providerModel,
        status: apiErr.status,
        reason: apiErr.reason,
        detail: summarizeReason(apiErr.reason),
      });

      console.warn(
        `[EATHER AI Fallback] ${candidate.provider}/${candidate.providerModel} failed (${apiErr.status ?? 'ERR'} ${apiErr.reason}). Trying next option.`
      );
    } finally {
      cleanup();
    }
  }

  throw new AllProvidersFailedError(attempts);
}

export async function* streamLlmCompletion(opts: {
  model: ResolvedModel;
  systemPrompt: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): AsyncGenerator<StreamChunk> {
  yield* streamSingleModel({
    model: opts.model,
    systemPrompt: opts.systemPrompt,
    messages: opts.messages,
    signal: opts.signal,
    fetchFn: opts.fetchImpl || fetch,
  });
}

async function* streamSingleModel(opts: {
  model: ResolvedModel;
  systemPrompt: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  fetchFn: typeof fetch;
}): AsyncGenerator<StreamChunk> {
  if (opts.model.provider === 'gemini') {
    yield* streamGemini(opts);
  } else if (opts.model.provider === 'openai') {
    yield* streamOpenAI(opts);
  } else {
    yield* streamAnthropic(opts);
  }
}

async function* streamGemini(opts: {
  model: ResolvedModel;
  systemPrompt: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  fetchFn: typeof fetch;
}): AsyncGenerator<StreamChunk> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderApiError({
      provider: 'gemini',
      model: opts.model.providerModel,
      status: null,
      reason: 'invalid_key',
      message: 'GEMINI_API_KEY is not configured.',
    });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    opts.model.providerModel
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const contents = opts.messages.map((m) => {
    const parts: Array<Record<string, unknown>> = [{ text: m.content }];
    if (m.images?.length) {
      for (const img of m.images) {
        parts.push({ inline_data: { mime_type: img.mimeType, data: img.base64 } });
      }
    }
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  const res = await opts.fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: opts.signal,
    body: JSON.stringify({
      system_instruction: opts.systemPrompt ? { parts: [{ text: opts.systemPrompt }] } : undefined,
      contents,
      generationConfig: {
        temperature: opts.model.temperature,
      },
    }),
  });

  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => '');
    const reason = classifyProviderError('gemini', res.status, body);
    throw new ProviderApiError({
      provider: 'gemini',
      model: opts.model.providerModel,
      status: res.status,
      reason,
      message: `Gemini API error (${res.status}): ${summarizeReason(reason)}`,
    });
  }

  let tokensIn = 0;
  let tokensOut = 0;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const text = parsed?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('');
        if (text) yield { text };
        if (parsed?.usageMetadata) {
          tokensIn = parsed.usageMetadata.promptTokenCount || tokensIn;
          tokensOut = parsed.usageMetadata.candidatesTokenCount || tokensOut;
        }
      } catch {
        // Ignore partial SSE chunk
      }
    }
  }
  yield { done: true, tokensIn, tokensOut };
}

async function* streamOpenAI(opts: {
  model: ResolvedModel;
  systemPrompt: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  fetchFn: typeof fetch;
}): AsyncGenerator<StreamChunk> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderApiError({
      provider: 'openai',
      model: opts.model.providerModel,
      status: null,
      reason: 'invalid_key',
      message: 'OPENAI_API_KEY is not configured.',
    });
  }

  const isReasoning = /^o\d/.test(opts.model.providerModel);
  const msgs: Array<Record<string, unknown>> = [];
  if (opts.systemPrompt) {
    msgs.push({ role: isReasoning ? 'developer' : 'system', content: opts.systemPrompt });
  }
  for (const m of opts.messages) {
    if (m.images?.length && !isReasoning) {
      msgs.push({
        role: m.role,
        content: [
          { type: 'text', text: m.content },
          ...m.images.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
          })),
        ],
      });
    } else {
      msgs.push({ role: m.role, content: m.content });
    }
  }

  const body: Record<string, unknown> = {
    model: opts.model.providerModel,
    messages: msgs,
    stream: true,
    stream_options: { include_usage: true },
  };
  if (!isReasoning) body.temperature = opts.model.temperature;

  const res = await opts.fetchFn('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: opts.signal,
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    const reason = classifyProviderError('openai', res.status, text);
    throw new ProviderApiError({
      provider: 'openai',
      model: opts.model.providerModel,
      status: res.status,
      reason,
      message: `OpenAI API error (${res.status}): ${summarizeReason(reason)}`,
    });
  }

  let tokensIn = 0;
  let tokensOut = 0;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (delta) yield { text: delta };
        if (parsed?.usage) {
          tokensIn = parsed.usage.prompt_tokens || tokensIn;
          tokensOut = parsed.usage.completion_tokens || tokensOut;
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }
  yield { done: true, tokensIn, tokensOut };
}

async function* streamAnthropic(opts: {
  model: ResolvedModel;
  systemPrompt: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  fetchFn: typeof fetch;
}): AsyncGenerator<StreamChunk> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderApiError({
      provider: 'anthropic',
      model: opts.model.providerModel,
      status: null,
      reason: 'invalid_key',
      message: 'ANTHROPIC_API_KEY is not configured.',
    });
  }

  const messages = opts.messages.map((m) => {
    if (m.images?.length) {
      return {
        role: m.role,
        content: [
          ...m.images.map((img) => ({
            type: 'image',
            source: { type: 'base64', media_type: img.mimeType, data: img.base64 },
          })),
          { type: 'text', text: m.content },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });

  const res = await opts.fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    signal: opts.signal,
    body: JSON.stringify({
      model: opts.model.providerModel,
      max_tokens: 4096,
      temperature: opts.model.temperature,
      system: opts.systemPrompt || undefined,
      messages,
      stream: true,
    }),
  });

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    const reason = classifyProviderError('anthropic', res.status, text);
    throw new ProviderApiError({
      provider: 'anthropic',
      model: opts.model.providerModel,
      status: res.status,
      reason,
      message: `Anthropic API error (${res.status}): ${summarizeReason(reason)}`,
    });
  }

  let tokensIn = 0;
  let tokensOut = 0;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
          yield { text: parsed.delta.text };
        }
        if (parsed.type === 'message_start' && parsed.message?.usage) {
          tokensIn = parsed.message.usage.input_tokens || tokensIn;
        }
        if (parsed.type === 'message_delta' && parsed.usage) {
          tokensOut = parsed.usage.output_tokens || tokensOut;
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }
  yield { done: true, tokensIn, tokensOut };
}

export async function generateFullText(opts: {
  eatherId: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<{
  text: string;
  provider: LlmProvider;
  model: string;
  tokensIn: number;
  tokensOut: number;
  fallbackUsed: boolean;
}> {
  let text = '';
  let tokensIn = 0;
  let tokensOut = 0;
  let usedProvider: LlmProvider = 'gemini';
  let usedModel = '';
  let fallbackUsed = false;

  for await (const chunk of streamLlmWithFallback({
    eatherId: opts.eatherId,
    systemPrompt: opts.systemPrompt,
    messages: [{ role: 'user', content: opts.userPrompt }],
    temperature: opts.temperature,
  })) {
    if (chunk.provider) usedProvider = chunk.provider;
    if (chunk.providerModel) usedModel = chunk.providerModel;
    if (chunk.fallbackUsed !== undefined) fallbackUsed = chunk.fallbackUsed;
    if (chunk.text) text += chunk.text;
    if (chunk.tokensIn) tokensIn = chunk.tokensIn;
    if (chunk.tokensOut) tokensOut = chunk.tokensOut;
  }

  return { text, provider: usedProvider, model: usedModel, tokensIn, tokensOut, fallbackUsed };
}
