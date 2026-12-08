const baseDir = __dirname.replace(/\\/g, '/');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    `${baseDir}/frontend/index.html`,
    `${baseDir}/frontend/src/**/*.{ts,tsx,js,jsx}`,
    `${baseDir}/backend/public/**/*.{html,js}`
  ],
  theme: {
    extend: {
      colors: {
        ampracore: {
          red: '#A00000',
          black: '#0B0B0B',
          white: '#ffffff',
          bg: '#F8FAFC',
        },
        primary: {
          DEFAULT: '#A00000',
          foreground: '#ffffff',
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}