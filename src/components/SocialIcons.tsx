import { Facebook, Instagram, Linkedin, Youtube } from "lucide-react";
import type { ComponentType } from "react";

type IconProps = { className?: string };
const svg = (path: string) => function Icon({ className }: IconProps) {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}><path d={path} /></svg>;
};

/** Brand marks not in the icon library: X, Threads, TikTok, Google. */
const X = svg("M17.75 3h3.07l-6.71 7.67L22 21h-6.18l-4.84-6.33L5.44 21H2.37l7.18-8.2L2 3h6.33l4.38 5.79L17.75 3Zm-1.08 16.17h1.7L7.4 4.74H5.58l11.09 14.43Z");
const Threads = svg("M12.18 22h-.01c-3.03-.02-5.36-1.02-6.93-2.97C3.85 17.29 3.14 14.88 3.11 12v-.01c.03-2.88.74-5.29 2.13-7.02C6.81 3.02 9.15 2.02 12.17 2h.02c2.32.02 4.26.61 5.77 1.77 1.42 1.08 2.42 2.63 2.97 4.6l-1.72.48c-.94-3.34-3.3-5.04-7.03-5.07-2.46.02-4.32.79-5.53 2.3C5.52 7.49 4.94 9.47 4.92 12c.02 2.53.6 4.51 1.73 5.92 1.21 1.51 3.07 2.29 5.53 2.3 2.22-.02 3.69-.53 4.91-1.73 1.39-1.36 1.37-3.03.92-4.05-.26-.6-.74-1.1-1.38-1.48-.16 1.15-.52 2.08-1.08 2.78-.75.93-1.81 1.44-3.15 1.51-1.01.06-1.99-.18-2.75-.68-.9-.59-1.43-1.5-1.48-2.55-.06-1.03.35-1.98 1.14-2.66.76-.65 1.82-1.03 3.08-1.1.93-.05 1.79-.01 2.58.12-.11-.65-.32-1.17-.65-1.54-.44-.51-1.12-.77-2.03-.77h-.03c-.73 0-1.71.2-2.34 1.15l-1.52-1.02c.84-1.25 2.21-1.94 3.86-1.94h.04c2.76.02 4.4 1.71 4.57 4.66.09.04.19.08.28.12 1.3.61 2.25 1.53 2.75 2.67.7 1.58.76 4.16-1.34 6.21C17.62 21.16 15.62 21.98 12.18 22Zm.95-9.74c-.25 0-.51.01-.77.02-1.85.11-3 .96-2.93 2.17.07 1.27 1.46 1.85 2.8 1.78 1.23-.07 2.84-.55 3.11-3.73-.69-.15-1.43-.24-2.21-.24Z");
const TikTok = svg("M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z");
const Google = svg("M21.35 11.1H12v2.98h5.39c-.5 2.5-2.62 3.92-5.39 3.92a6 6 0 1 1 3.93-10.53l2.23-2.23A9.17 9.17 0 0 0 12 2.9a9.1 9.1 0 1 0 0 18.2c4.59 0 8.77-3.34 8.77-9.1 0-.52-.08-1.07-.17-1.6Z");

const ICONS: Record<string, ComponentType<IconProps>> = {
  facebook: Facebook, instagram: Instagram, linkedin: Linkedin, youtube: Youtube,
  tiktok: TikTok, x: X, twitter: X, threads: Threads, google: Google, "google business": Google, "google business profile": Google,
};

/** Match "Instagram", "instagram", "X (Twitter)" or "Google Business" to an icon. */
export function socialIcon(platform?: string) {
  const p = (platform || "").toLowerCase().replace(/\(.*\)/, "").trim();
  return ICONS[p] || (p.startsWith("google") ? Google : p.startsWith("x") ? X : undefined);
}
