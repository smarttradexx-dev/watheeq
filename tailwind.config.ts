import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0f2942',
        teal: '#0d9488',
      },
      fontFamily: {
        sans: ['Cairo', 'Noto Kufi Arabic', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config
