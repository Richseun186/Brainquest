import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef6ff",
          100: "#d9ecff",
          200: "#bcddff",
          300: "#8ec6ff",
          400: "#59a5ff",
          500: "#2f83ff",
          600: "#1663f0",
          700: "#124fd1",
          800: "#1542a8",
          900: "#173b85",
        },
        sunny: "#ffc93c",
        grape: "#8b5cf6",
        coral: "#ff6b6b",
        mint: "#2dd4bf",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        "4xl": "2rem",
        "5xl": "2.5rem",
      },
      boxShadow: {
        pop: "0 8px 0 0 rgba(0,0,0,0.12)",
        "pop-dark": "0 8px 0 0 rgba(0,0,0,0.45)",
        glow: "0 0 24px rgba(47,131,255,0.45)",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
        wiggle: {
          "0%, 100%": { transform: "rotate(-3deg)" },
          "50%": { transform: "rotate(3deg)" },
        },
        "pop-in": {
          "0%": { transform: "scale(0.85)", opacity: "0" },
          "70%": { transform: "scale(1.04)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
      animation: {
        float: "float 3s ease-in-out infinite",
        wiggle: "wiggle 0.6s ease-in-out infinite",
        "pop-in": "pop-in 0.35s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
