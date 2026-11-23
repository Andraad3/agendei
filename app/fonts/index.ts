import localFont from "next/font/local";

/** Texto e interface. */
export const instrumentSans = localFont({
  variable: "--font-instrument",
  display: "swap",
  src: [
    { path: "./instrument-sans/400.woff2", weight: "400", style: "normal" },
    { path: "./instrument-sans/500.woff2", weight: "500", style: "normal" },
    { path: "./instrument-sans/600.woff2", weight: "600", style: "normal" },
    { path: "./instrument-sans/700.woff2", weight: "700", style: "normal" },
  ],
});

/** Títulos, horas e preços. */
export const bigShoulders = localFont({
  variable: "--font-big-shoulders",
  display: "swap",
  preload: false,
  src: [
    { path: "./big-shoulders-display/800.woff2", weight: "800", style: "normal" },
    { path: "./big-shoulders-display/900.woff2", weight: "900", style: "normal" },
  ],
});
