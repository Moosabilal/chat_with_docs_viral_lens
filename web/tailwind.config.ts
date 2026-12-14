import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { 950: "#05060a", 900: "#080a10", 800: "#0d1018", 700: "#141824", 600: "#1d2233" },
        amber: { lens: "#ffb454" },
        lens: { DEFAULT: "#ffb454", soft: "#ffd9a0", deep: "#c97a1a" },
        cyanx: "#6fe7ff",
      },
      fontFamily: {
        display: ["var(--font-display)", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      keyframes: {
        drift: { "0%,100%": { transform: "translate3d(0,0,0)" }, "50%": { transform: "translate3d(0,-14px,0)" } },
        sweep: { "0%": { transform: "translateY(-10%)", opacity: "0" }, "10%,90%": { opacity: "1" }, "100%": { transform: "translateY(110%)", opacity: "0" } },
        pulseRing: { "0%": { transform: "scale(.8)", opacity: ".6" }, "100%": { transform: "scale(2.2)", opacity: "0" } },
        shimmer: { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
      },
      animation: {
        drift: "drift 7s ease-in-out infinite",
        sweep: "sweep 3.6s cubic-bezier(.4,0,.2,1) infinite",
        pulseRing: "pulseRing 2.4s ease-out infinite",
        shimmer: "shimmer 3s linear infinite",
      },
    },
  },
  plugins: [],
};
export default config;
