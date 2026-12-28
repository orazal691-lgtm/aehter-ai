export interface SlideData {
  id: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  notes?: string;
}

export const SLIDE_THEMES: Record<
  string,
  { name: string; bg: string; card: string; accent: string; text: string; muted: string }
> = {
  nebula: {
    name: 'Nebula Purple',
    bg: '09091E',
    card: '141438',
    accent: '8B5CF6',
    text: 'F8FAFC',
    muted: 'CBD5E1',
  },
  aurora: {
    name: 'Aurora Cyan',
    bg: '04111D',
    card: '0A2034',
    accent: '06B6D4',
    text: 'F0F9FF',
    muted: 'BAE6FD',
  },
  obsidian: {
    name: 'Obsidian Blue',
    bg: '050712',
    card: '10162F',
    accent: '3B82F6',
    text: 'FFFFFF',
    muted: 'CBD5E1',
  },
  glacial: {
    name: 'Glacial White',
    bg: 'F8FAFC',
    card: 'FFFFFF',
    accent: '6D28D9',
    text: '0F172A',
    muted: '475569',
  },
  solar: {
    name: 'Plasma Violet',
    bg: '11071F',
    card: '201038',
    accent: 'A855F7',
    text: 'FAF5FF',
    muted: 'E9D5FF',
  },
};

