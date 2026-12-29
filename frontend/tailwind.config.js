/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#0F3D36",
          soft: "#E8F5F1",
        },
        background: "#F6F8F7",
        surface: "#FFFFFF",
        border: "#E5ECE8",
        text: {
          DEFAULT: "#0D2420",
          2: "#526661",
        },
        muted: "#8C9E9A",
        success: "#0F7B5F",
        warning: "#B45309",
        danger: "#B91C1C",
        info: "#1D4ED8",
        // Token lama, dipertahankan sampai halaman lain selesai dimigrasi.
        green: {
          primary: "#1a7a1a",
          dark: "#155a15",
          light: "#2ea62e",
          sidebar: "#1c8a1c",
        },
      },
      fontFamily: {
        sans: ['"Public Sans"', "sans-serif"],
      },
      fontSize: {
        display: ["28px", { lineHeight: "36px" }],
      },
      borderRadius: {
        control: "6px",
        panel: "8px",
      },
      boxShadow: {
        overlay: "0 8px 24px rgba(13, 36, 32, 0.12)",
      },
    },
  },
  plugins: [],
};
