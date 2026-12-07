/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      transitionTimingFunction: {
          'out-expo': 'cubic-bezier(0.19, 1, 0.22, 1)',
        },
        keyframes: {
          'loading-bar': {
            '0%': { width: '0%', left: '0%' },
            '50%': { width: '100%', left: '0%' },
            '100%': { width: '0%', left: '100%' },
          }
        },
        animation: {
          'loading-bar': 'loading-bar 1.5s infinite ease-in-out',
        },
      // Rampa neutra (grafite) + um acento da marca. As cores neon antigas apontam para
      // os mesmos valores calmos, para não existir mais de um verde/azul/roxo no app.
      colors: {
        'ecos-bg': '#0d0d0f',
        'surface': '#141417',
        'raised': '#1b1b1f',
        'glass': 'rgba(255, 255, 255, 0.05)',
        'glass-border': 'rgba(255, 255, 255, 0.08)',
        'accent': '#4ade80',
        'neon-blue': '#a1a1aa',
        'neon-purple': '#a1a1aa',
        'neon-red': '#f87171',
        'neon-green': '#4ade80',
        'text-main': '#ededee',
        'text-secondary': '#a1a1aa',
        'text-muted': '#71717a',
      },
      fontFamily: {
        rajdhani: ['Rajdhani', 'sans-serif'],
        inter: ['Inter', 'sans-serif'],
      }
    },
  },
  plugins: [
    require("tailwindcss-animate")
  ],
}