import type { MetadataRoute } from "next";

/** Web app manifest: lets the site be added to the home screen with the Khatamku icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Khatamku",
    short_name: "Khatamku",
    description: "Khatam Qur’an tracker yang membantu kamu merencanakan perjalanan khatam sesuai kemampuanmu.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#232323",
    theme_color: "#232323",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
