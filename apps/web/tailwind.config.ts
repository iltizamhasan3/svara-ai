import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Arimo", "Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        brand: {
          DEFAULT: "#2F5BEA",
          hover: "#2347B8",
          soft: "#EEF3FE",
          pill: "#E4ECFD",
          border: "#C9D7FA",
        },
        canvas: "#F7F8FA",
        ink: {
          primary: "#1B2430",
          secondary: "#4B5563",
          muted: "#5B6573",
          subtle: "#8A94A3",
        },
        line: {
          subtle: "#E3E7ED",
          strong: "#CBD2DC",
        },
        sentiment: {
          pos: "#1F7A4D",
          posText: "#14633B",
          posBg: "#E3F4EA",
          neg: "#B3361F",
          negText: "#9A2B16",
          negBg: "#FBE7E3",
          neu: "#5B6573",
          neuBg: "#EEF0F3",
        },
      },
      borderRadius: {
        card: "12px",
        subcard: "10px",
        control: "8px",
      },
    },
  },
  plugins: [],
} satisfies Config;
