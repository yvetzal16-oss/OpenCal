/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        canvas: {
          light: '#F7F7F9',
          dark: '#0B0B0D',
        },
        surface: {
          light: '#FFFFFF',
          dark: '#16161A',
        },
        ink: {
          DEFAULT: '#131014',
          muted: '#6B6B76',
        },
        macro: {
          protein: '#E85D5D',
          carbs: '#E89B48',
          fat: '#4A90E2',
          health: '#2ECC71',
          water: '#38BDF8',
        },
      },
      borderRadius: {
        card: '1.25rem',
      },
    },
  },
  plugins: [],
};
