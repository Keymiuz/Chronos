import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#121824',
        ember: '#f16a2d',
        bronze: '#d5a252',
        mist: '#d8e2ef',
        midnight: '#0c1018',
        panel: '#151d29',
        ocean: '#123851',
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(213, 162, 82, 0.18), 0 20px 50px rgba(3, 8, 20, 0.45)',
      },
      backgroundImage: {
        grain:
          'radial-gradient(circle at top, rgba(241, 106, 45, 0.12), transparent 35%), radial-gradient(circle at bottom right, rgba(22, 85, 128, 0.3), transparent 30%)',
      },
      fontFamily: {
        display: ['var(--font-space-grotesk)', 'sans-serif'],
        mono: ['var(--font-ibm-plex-mono)', 'monospace'],
      },
    },
  },
  plugins: [],
}

export default config
