import type { Config } from "tailwindcss";

// Palet SVARA: navy, biru, biru muda, pasir, krem.
// Varian "ink"/"deep" adalah versi lebih gelap yang lolos kontras WCAG AA
// untuk teks kecil; warna dasar #6792cc, #c4dbf2, #d7c0aa hanya untuk
// aksen, latar, garis, dan ornamen.
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Arimo", "Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        navy: {
          DEFAULT: "#1D2A57",
          deep: "#152044",
          soft: "#2A3A72",
        },
        sky: {
          DEFAULT: "#6792CC",
          ink: "#3E65A0",
          deep: "#365A92",
        },
        mist: {
          DEFAULT: "#C4DBF2",
          soft: "#E6F0FA",
        },
        sand: {
          DEFAULT: "#D7C0AA",
          ink: "#7A5F46",
          soft: "#ECE0D3",
          line: "#E6DCCF",
          edge: "#9C8A74",
        },
        cream: {
          DEFAULT: "#F3ECE5",
          soft: "#FAF6F1",
        },
        ink: {
          primary: "#1D2A57",
          secondary: "#4A5478",
          muted: "#55607F",
        },
        sentiment: {
          pos: "#2E7A57",
          posText: "#276B4C",
          posBg: "#E2F0E6",
          neg: "#B24A3B",
          negText: "#A23F31",
          negBg: "#F7E3DD",
          neu: "#6792CC",
          neuText: "#4F5F7F",
          neuBg: "#E6EBF3",
        },
      },
      borderRadius: {
        card: "18px",
        subcard: "14px",
        control: "12px",
      },
      boxShadow: {
        soft: "0 1px 2px rgba(29,42,87,0.04), 0 8px 24px -12px rgba(29,42,87,0.14)",
        lift: "0 2px 4px rgba(29,42,87,0.05), 0 18px 36px -16px rgba(29,42,87,0.24)",
      },
      keyframes: {
        twinkle: {
          "0%, 100%": { opacity: "1", transform: "scale(1) rotate(0deg)" },
          "50%": { opacity: "0.35", transform: "scale(0.82) rotate(12deg)" },
        },
        wiggle: {
          "0%, 100%": { transform: "rotate(-2deg)" },
          "30%": { transform: "rotate(1.5deg)" },
          "65%": { transform: "rotate(-3.5deg)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        twinkle: "twinkle 3.6s ease-in-out infinite",
        "spin-slow": "spin 28s linear infinite",
        wiggle: "wiggle 0.7s ease-in-out",
        float: "float 5s ease-in-out infinite",
        shimmer: "shimmer 1.8s ease-in-out infinite",
        "accordion-down": "accordion-down 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
        "accordion-up": "accordion-up 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
} satisfies Config;
