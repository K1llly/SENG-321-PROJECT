/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#4F46E5',
          50: '#EEF2FF',
          100: '#E0E7FF',
          600: '#4F46E5',
          700: '#4338CA'
        },
        sidebar: '#1E1B4B',
        page: '#F8FAFC',
        line: '#E2E8F0',
        ink: '#0F172A',
        muted: '#64748B',
        success: '#16A34A',
        danger: '#DC2626',
        warning: '#B45309'
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif']
      }
    }
  },
  plugins: []
}
