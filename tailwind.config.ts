import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-space-grotesk)', 'var(--font-inter)', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'monospace'],
      },
      colors: {
        eather: {
          purple: '#8B5CF6',
          violet: '#A855F7',
          blue: '#3B82F6',
          cyan: '#06B6D4',
          aqua: '#22D3EE',
          obsidian: '#03030A',
          midnight: '#070716',
          surface: '#0D0E22',
        },
      },
      animation: {
        'aurora-slow': 'aurora 18s ease-in-out infinite',
        'aurora-reverse': 'auroraReverse 24s ease-in-out infinite',
        'float-slow': 'float 7s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 3.5s ease-in-out infinite',
        'spin-slow': 'spin 20s linear infinite',
        'border-flow': 'borderFlow 6s linear infinite',
      },
      keyframes: {
        aurora: {
          '0%, 100%': { transform: 'translate(0px, 0px) scale(1) rotate(0deg)' },
          '33%': { transform: 'translate(40px, -30px) scale(1.12) rotate(6deg)' },
          '66%': { transform: 'translate(-25px, 25px) scale(0.95) rotate(-4deg)' },
        },
        auroraReverse: {
          '0%, 100%': { transform: 'translate(0px, 0px) scale(1) rotate(0deg)' },
          '50%': { transform: 'translate(-45px, -25px) scale(1.15) rotate(-8deg)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.55', transform: 'scale(1)' },
          '50%': { opacity: '0.95', transform: 'scale(1.06)' },
        },
        borderFlow: {
          '0%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
          '100%': { backgroundPosition: '0% 50%' },
        },
      },
      boxShadow: {
        'glow-purple': '0 0 32px -6px rgba(139, 92, 246, 0.55)',
        'glow-cyan': '0 0 32px -6px rgba(6, 182, 212, 0.55)',
        'glow-blue': '0 0 32px -6px rgba(59, 130, 246, 0.55)',
        'glass-dark': '0 8px 40px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
        'glass-light': '0 8px 32px rgba(59, 130, 246, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
      },
    },
  },
  plugins: [],
};

export default config;

