import { getConfiguredLlmProviders } from './ai-providers';
import { getSearchProvider } from './web-search';
import { getImageProvider, getVideoProvider } from './media-providers';
import { getEmailProviderName } from './email';
import { isSupabaseAuthConfigured } from './supabase/config';
import { getStorageBackend } from './storage';

export interface IntegrationStatus {
  llm: {
    configured: boolean;
    providers: string[];
    envHint: string;
  };
  search: {
    configured: boolean;
    provider: string | null;
    envHint: string;
  };
  image: {
    configured: boolean;
    provider: string | null;
    envHint: string;
  };
  video: {
    configured: boolean;
    provider: string | null;
    envHint: string;
  };
  voiceBackend: {
    configured: boolean;
    provider: string | null;
    envHint: string;
  };
  email: {
    configured: boolean;
    provider: string | null;
    envHint: string;
  };
  oauth: {
    google: boolean;
    supabaseGoogle: boolean;
    apple: boolean;
  };
  payments: {
    stripe: boolean;
    razorpay: boolean;
    envHint: string;
  };
  storage: {
    configured: boolean;
    backend: 'supabase' | 'local' | 'unconfigured';
    envHint: string;
  };
}

export function getIntegrationStatus(): IntegrationStatus {
  const llmProviders = getConfiguredLlmProviders();
  const searchProvider = getSearchProvider();
  const imageProvider = getImageProvider();
  const videoProvider = getVideoProvider();
  const emailProvider = getEmailProviderName();

  return {
    llm: {
      configured: llmProviders.length > 0,
      providers: llmProviders,
      envHint: 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY',
    },
    search: {
      configured: Boolean(searchProvider),
      provider: searchProvider,
      envHint: 'TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY',
    },
    image: {
      configured: Boolean(imageProvider),
      provider: imageProvider,
      envHint: 'OPENAI_API_KEY, GEMINI_API_KEY (Imagen), or REPLICATE_API_TOKEN',
    },
    video: {
      configured: Boolean(videoProvider),
      provider: videoProvider,
      envHint: 'RUNWAY_API_KEY, LUMA_API_KEY, or REPLICATE_API_TOKEN',
    },
    voiceBackend: {
      configured: Boolean(process.env.OPENAI_API_KEY),
      provider: process.env.OPENAI_API_KEY ? 'openai' : null,
      envHint: 'OPENAI_API_KEY (optional for Whisper/TTS; browser Speech API works directly)',
    },
    email: {
      configured: Boolean(emailProvider),
      provider: emailProvider,
      envHint: 'RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS + EMAIL_FROM',
    },
    oauth: {
      google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      supabaseGoogle: isSupabaseAuthConfigured(),
      apple: Boolean(
        process.env.APPLE_CLIENT_ID &&
          process.env.APPLE_TEAM_ID &&
          process.env.APPLE_KEY_ID &&
          process.env.APPLE_PRIVATE_KEY
      ),
    },
    payments: {
      stripe: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      razorpay: Boolean(
        process.env.RAZORPAY_KEY_ID &&
          process.env.RAZORPAY_KEY_SECRET &&
          process.env.RAZORPAY_WEBHOOK_SECRET
      ),
      envHint: 'STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET or RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET',
    },
    storage: {
      configured: getStorageBackend() !== 'unconfigured',
      backend: getStorageBackend(),
      envHint: 'NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY + SUPABASE_STORAGE_BUCKET (private bucket)',
    },
  };
}

