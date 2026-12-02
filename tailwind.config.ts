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
        // Layered elevation — an ambient blur plus a tight contact shadow for depth.
        "elev-1": "0 1px 2px rgba(9,17,38,0.06), 0 6px 16px -8px rgba(9,17,38,0.22)",
        "elev-2": "0 2px 4px rgba(9,17,38,0.07), 0 14px 30px -12px rgba(9,17,38,0.3)",
        "elev-3": "0 6px 12px rgba(9,17,38,0.08), 0 28px 60px -20px rgba(9,17,38,0.4)",
        "glow-sunny": "0 0 26px rgba(251,191,36,0.55)",
        "glow-grape": "0 0 26px rgba(139,92,246,0.5)",
        "glow-mint": "0 0 26px rgba(45,212,191,0.5)",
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
        "float-slow": "float 6s ease-in-out infinite",
        wiggle: "wiggle 0.6s ease-in-out infinite",
        "pop-in": "pop-in 0.35s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
