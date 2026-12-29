export type PlanId = 'FREE' | 'PLUS' | 'PRO' | 'BUSINESS';
export type BillingCycle = 'MONTHLY' | 'YEARLY';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number; // total per year
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  accent: 'slate' | 'purple' | 'cyan' | 'blue';
  popular?: boolean;
  features: string[];
  limits: {
    dailyMessages: number;
    monthlyMessages: number;
    dailyUploads: number;
    maxFileSizeMB: number;
    maxStorageMB: number;
    dailyImages: number;
    dailyVideos: number;
    maxAssistants: number;
    maxPresentationsPerMonth: number;
    allowVideo: boolean;
    allowWorkspaces: boolean;
    priorityProcessing: boolean;
    maxTeamMembers: number;
  };
}

export const PLAN_ORDER: PlanId[] = ['FREE', 'PLUS', 'PRO', 'BUSINESS'];

export const PLANS: Record<PlanId, PlanDefinition> = {
  FREE: {
    id: 'FREE',
    name: 'Free',
    tagline: 'Start exploring intelligence beyond limits',
    monthlyPriceCents: 0,
    yearlyPriceCents: 0,
    monthlyPriceInr: 0,
    yearlyPriceInr: 0,
    accent: 'slate',
    features: [
      'Basic AI chat with Eather Fast & Eather Smart',
      '25 messages per day',
      '3 file uploads per day (up to 5 MB)',
      'Standard response speed',
      'Saved conversation history',
      'Learning, coding & document studios',
    ],
    limits: {
      dailyMessages: 25,
      monthlyMessages: 500,
      dailyUploads: 3,
      maxFileSizeMB: 5,
      maxStorageMB: 100,
      dailyImages: 0,
      dailyVideos: 0,
      maxAssistants: 3,
      maxPresentationsPerMonth: 3,
      allowVideo: false,
      allowWorkspaces: false,
      priorityProcessing: false,
      maxTeamMembers: 1,
    },
  },
  PLUS: {
    id: 'PLUS',
    name: 'Plus',
    tagline: 'Enhanced speed, vision & creative power',
    monthlyPriceCents: 2000,
    yearlyPriceCents: 19200,
    monthlyPriceInr: 1699,
    yearlyPriceInr: 16299,
    accent: 'purple',
    features: [
      '150 messages per day',
      'Eather Creative & Eather Vision models',
      'Faster streaming responses',
      '15 file uploads per day (up to 15 MB)',
      'Image generation studio (10/day when configured)',
      'Up to 15 custom AI assistants',
      'Extended presentation & document tools',
    ],
    limits: {
      dailyMessages: 150,
      monthlyMessages: 3000,
      dailyUploads: 15,
      maxFileSizeMB: 15,
      maxStorageMB: 1024,
      dailyImages: 10,
      dailyVideos: 0,
      maxAssistants: 15,
      maxPresentationsPerMonth: 25,
      allowVideo: false,
      allowWorkspaces: false,
      priorityProcessing: false,
      maxTeamMembers: 1,
    },
  },
  PRO: {
    id: 'PRO',
    name: 'Pro',
    tagline: 'Deep reasoning, media & research mastery',
    monthlyPriceCents: 4900,
    yearlyPriceCents: 46800,
    monthlyPriceInr: 3999,
    yearlyPriceInr: 38299,
    accent: 'cyan',
    popular: true,
    features: [
      '600 messages per day',
      'All models incl. Eather Pro & Eather Reasoning',
      'Priority response processing',
      'Advanced PDF, DOCX, Excel & CSV analysis (up to 50 MB)',
      'Image generation (40/day when configured)',
      'Video generation studio (8/day when configured)',
      'Unlimited custom AI assistants & presentations',
    ],
    limits: {
      dailyMessages: 600,
      monthlyMessages: 12000,
      dailyUploads: 50,
      maxFileSizeMB: 50,
      maxStorageMB: 5120,
      dailyImages: 40,
      dailyVideos: 8,
      maxAssistants: 100,
      maxPresentationsPerMonth: 200,
      allowVideo: true,
      allowWorkspaces: false,
      priorityProcessing: true,
      maxTeamMembers: 1,
    },
  },
  BUSINESS: {
    id: 'BUSINESS',
    name: 'Business',
    tagline: 'Collaborative workspaces for ambitious teams',
    monthlyPriceCents: 9900,
    yearlyPriceCents: 94800,
    monthlyPriceInr: 7999,
    yearlyPriceInr: 76799,
    accent: 'blue',
    features: [
      '2,000 messages per day per workspace owner',
      'Team workspaces & up to 25 members',
      'Shared conversations & team AI assistants',
      'Workspace-scoped owner & role permissions',
      'Team usage analytics & centralized billing',
      '100 MB file uploads & highest media quotas',
      'Priority processing across every studio',
    ],
    limits: {
      dailyMessages: 2000,
      monthlyMessages: 40000,
      dailyUploads: 150,
      maxFileSizeMB: 100,
      maxStorageMB: 25600,
      dailyImages: 100,
      dailyVideos: 25,
      maxAssistants: 500,
      maxPresentationsPerMonth: 1000,
      allowVideo: true,
      allowWorkspaces: true,
      priorityProcessing: true,
      maxTeamMembers: 25,
    },
  },
};

export function planMeetsMinimum(userPlan: PlanId, minPlan: PlanId): boolean {
  return PLAN_ORDER.indexOf(userPlan) >= PLAN_ORDER.indexOf(minPlan);
}

export function normalizePlanId(plan?: string | null): PlanId {
  const upper = (plan || 'FREE').toUpperCase();
  if (upper in PLANS) return upper as PlanId;
  return 'FREE';
}

export function getPlanPriceCents(plan: PlanId, cycle: BillingCycle): number {
  const def = PLANS[plan];
  return cycle === 'YEARLY' ? def.yearlyPriceCents : def.monthlyPriceCents;
}

export function getPlanPriceInr(plan: PlanId, cycle: BillingCycle): number {
  const def = PLANS[plan];
  return cycle === 'YEARLY' ? def.yearlyPriceInr : def.monthlyPriceInr;
}

