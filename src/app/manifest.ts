import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "IPO Lens", short_name: "IPO Lens", description: "Indian IPOs, GMP and allotment for your family.",
    start_url: "/", display: "standalone", background_color: "#2440d6", theme_color: "#2440d6",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Allotment", url: "/allotment" }, { name: "GMP", url: "/gmp" }],
  };
}
