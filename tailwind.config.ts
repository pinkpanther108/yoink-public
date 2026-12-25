import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        cormorant: ['var(--font-cormorant)', 'Georgia', 'serif'],
        jost: ['var(--font-jost)', 'system-ui', 'sans-serif'],
      },
      colors: {
        cream: '#FAF7F2',
        ink: '#1A1A1A',
        navy: '#1B2A4A',
        gold: '#C4882A',
        'gold-light': '#E8B86D',
      },
    },
  },
  plugins: [],
};

export default config;
