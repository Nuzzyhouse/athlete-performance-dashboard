import type { MetadataRoute } from "next";

// Name and icon used when the dashboard is added to a phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "X3 Performance Dashboard",
    short_name: "X3",
    start_url: "/",
    display: "browser",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
