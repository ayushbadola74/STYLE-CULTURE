/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'styleculture-black': '#000000',
        'styleculture-bg': '#F7F7F5',
        'styleculture-ivory': '#EFEDE8',
        'styleculture-charcoal': '#333333',
        'styleculture-grey': '#777777',
        'styleculture-border': '#D8D6D1',
        'styleculture-dark': '#181818',
      },
      fontFamily: {
        serif: ['Cormorant Garamond', 'serif'],
        sans: ['Plus Jakarta Sans', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
