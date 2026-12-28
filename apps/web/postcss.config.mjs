/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    tailwindcss: {},
    './theme/light-theme.cjs': {},
    autoprefixer: {},
  },
};

export default config;
