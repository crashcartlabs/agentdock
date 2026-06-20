import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        dock: {
          ink: "#101828",
          muted: "#667085",
          panel: "#ffffff",
          line: "#d0d5dd",
          blue: "#155eef"
        }
      },
      boxShadow: {
        soft: "0 16px 40px rgba(16, 24, 40, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
