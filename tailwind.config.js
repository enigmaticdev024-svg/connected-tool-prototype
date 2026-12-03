/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8',
          500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#312e81',
        },
      },
      keyframes: {
        'fade-in': { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } },
        flash: { '0%': { boxShadow: '0 0 0 0 rgba(16,185,129,0.6)' }, '100%': { boxShadow: '0 0 0 6px rgba(16,185,129,0)' } },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out',
        flash: 'flash 1.2s ease-out',
      },
    },
  },
  plugins: [],
};
