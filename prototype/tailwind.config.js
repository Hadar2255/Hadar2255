/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./*.{js,jsx}", "./SummAIMobileApp.jsx"],
  theme: {
    extend: {
      colors: {
        sapphire: "#0F2042",
      },
      fontFamily: {
        heebo: ["Heebo", "Assistant", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
