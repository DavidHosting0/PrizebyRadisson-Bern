import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        'p-canvas': 'var(--p-canvas)',
        'p-surface': 'var(--p-surface)',
        'p-raised': 'var(--p-raised)',
        'p-field': 'var(--p-field)',
        'p-line': 'var(--p-line)',
        'p-edge': 'var(--p-edge)',
        'p-ring': 'var(--p-ring)',
        'p-tile': 'var(--p-tile)',
        'p-hover': 'var(--p-hover)',
        'p-text': 'var(--p-text)',
        'p-soft': 'var(--p-soft)',
        'p-muted': 'var(--p-muted)',
        'p-strong': 'var(--p-strong)',
        'p-on-strong': 'var(--p-on-strong)',
        'p-action': 'var(--p-action)',
        'p-action-hover': 'var(--p-action-hover)',
        'p-on-action': 'var(--p-on-action)',
        'p-mine': 'var(--p-mine)',
        'p-pick': 'var(--p-pick)',
        'p-focus': 'var(--p-focus)',
        'p-track': 'var(--p-track)',
        'p-scrim': 'var(--p-scrim)',
        'p-amber': 'var(--p-amber)',
        'p-amber-bg': 'var(--p-amber-bg)',
        'p-blue': 'var(--p-blue)',
        'p-blue-bg': 'var(--p-blue-bg)',
        'p-green': 'var(--p-green)',
        'p-green-bg': 'var(--p-green-bg)',
        'p-red': 'var(--p-red)',
        'p-red-bg': 'var(--p-red-bg)',
        'p-urgent': 'var(--p-urgent)',
        success: '#3D9A6A',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        btn: '10px',
      },
      boxShadow: {
        lift: 'var(--p-lift)',
        soft: 'var(--p-shadow)',
      },
      transitionDuration: {
        tap: '150ms',
        panel: '200ms',
      },
      transitionTimingFunction: {
        panel: 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
