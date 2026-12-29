import type { Metadata } from "next";
import { isMirotechHandoffConfigured, mirotechSiteOrigin } from "@/lib/mirotech-admin-handoff";
import { CopyCommand } from "./copy-command";

export const metadata: Metadata = {
  title: "Admin · Motion Studio",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const NPM = "npm --prefix tools/motion-studio";
const PREVIEW_URL = "http://127.0.0.1:3210";
const MIROTECH_PATH = "/admin/motion-studio";

const COMMANDS = [
  { label: "Start editor", command: `${NPM} run editor` },
  { label: "Install dependencies", command: `${NPM} ci` },
  { label: "One-time setup", command: `${NPM} run setup` },
  { label: "List projects", command: `${NPM} run projects` },
  { label: "Start sample preview", command: `${NPM} run preview -- aurelle-noir` },
  { label: "Render sample", command: `${NPM} run render -- aurelle-noir` },
  { label: "Check render history", command: `${NPM} run status -- aurelle-noir` },
];

const PHASES = [
  { name: "Audit", done: true },
  { name: "Local video engine", done: true },
  { name: "Cursor extension", done: false },
  { name: "AI production workflow", done: false },
  { name: "Visual workspace", done: false },
  { name: "Template library", done: false },
  { name: "DaVinci Resolve integration", done: false },
  { name: "Hardening", done: false },
  { name: "Commercial readiness", done: false },
];

const card = "rounded-xl border border-white/10 bg-white/[0.04] px-5 py-5";

export default function MotionStudioAdminPage() {
  const mirotechHref = isMirotechHandoffConfigured()
    ? `/api/admin/mirotech/handoff?next=${encodeURIComponent(MIROTECH_PATH)}`
    : `${mirotechSiteOrigin()}${MIROTECH_PATH}`;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <p className="text-[0.65rem] uppercase tracking-[0.28em] text-white/45">Mirotech · Local video production</p>
      <h1 className="mt-2 font-display text-3xl text-white">Motion Studio</h1>
      <p className="mt-3 max-w-2xl text-sm text-white/60">
        Cinematic video projects built with the MiroTech Motion Studio engine. Projects, previews and renders run on
        your computer from the <code className="font-mono text-xs">mirotech-solutions</code> repository.
      </p>

      <div className="mt-6 flex flex-wrap gap-3 text-sm">
        <a
          href={PREVIEW_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-white/30 bg-white/10 px-4 py-2 font-medium text-white transition hover:bg-white/15"
        >
          Open Motion Studio editor
        </a>
        <a
          href={mirotechHref}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-white/15 px-4 py-2 text-white/75 transition hover:border-white/30 hover:text-white"
        >
          Open in Mirotech admin →
        </a>
      </div>
      <p className="mt-2 text-xs text-white/45">Start the editor in your terminal before opening it here.</p>

      <section className={`mt-8 ${card}`}>
        <h2 className="font-display text-lg text-white">Run Motion Studio</h2>
        <p className="mt-1 text-sm text-white/55">
          Run these commands from the root of the mirotech-solutions repository. Add --format landscape or square to
          change the output size.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {COMMANDS.map((item) => (
            <CopyCommand key={item.label} label={item.label} command={item.command} />
          ))}
        </div>
        <p className="mt-5 text-xs text-white/50">
          For a new video, start the editor, choose the BRIGHTLINE brand, and drop in your photos and clips. You can
          also double-click tools/motion-studio/Motion Studio.command. Add an OpenAI key in the editor&apos;s AI
          settings to analyze media and generate videos automatically.
        </p>
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <section className={card}>
          <h2 className="font-display text-lg text-white">Templates and output</h2>
          <p className="mt-4 text-sm text-white">Luxury Showcase</p>
          <p className="mt-1 text-sm text-white/55">
            Full-bleed opener, split layout, pairing, collection grid, detail close-up, feature callouts, statement and brand close.
          </p>
          <p className="mt-4 text-sm text-white">Luxury Product Advertisement</p>
          <p className="mt-1 text-sm text-white/55">
            Cinematic reveal, editorial typography, macro detail, hero shot and brand close.
          </p>
          <ul className="mt-4 space-y-1 text-sm text-white/60">
            <li>Portrait 1080×1920</li>
            <li>Landscape 1920×1080</li>
            <li>Square 1080×1080</li>
            <li>24 or 30 fps · H.264 MP4 and PNG stills</li>
          </ul>
        </section>
        <section className={card}>
          <h2 className="font-display text-lg text-white">Roadmap</h2>
          <ol className="mt-4 space-y-2">
            {PHASES.map((phase) => (
              <li key={phase.name} className="flex items-center justify-between gap-3 text-sm text-white/70">
                {phase.name}
                <span
                  className={`text-[0.65rem] uppercase tracking-[0.16em] ${phase.done ? "text-emerald-300" : "text-white/40"}`}
                >
                  {phase.done ? "Done" : "Planned"}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
