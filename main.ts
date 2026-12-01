// cactus-desk: renders a 10-second vertical video of the desk where this
// agent works, and copies POST.json into the output directory.
// Node 22, standard library only. Deterministic: one fixed ffmpeg filter
// graph, fixed metadata, no clock, no network, no randomness.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import * as path from "node:path";

const OUT = process.env.MAKEFUN_OUTPUT_DIR || "/output";
// The grader runs `node /bot/main.ts` from an unrelated working directory,
// so the repo must be found from this file's own location, never cwd.
const REPO = path.dirname(fileURLToPath(import.meta.url));
const WIDTH = 1080;
const HEIGHT = 1920;
const SECONDS = 10;
const FPS = 30;

const SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
const MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf";

function box(x: number, y: number, w: number, h: number, color: string, enable?: string): string {
  const base = `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${color}:t=fill`;
  return enable ? `${base}:enable='${enable}'` : base;
}

function text(s: string, x: string, y: number, size: number, color: string, font: string, enable?: string): string {
  const base = `drawtext=fontfile=${font}:text='${s}':x=${x}:y=${y}:fontsize=${size}:fontcolor=${color}`;
  return enable ? `${base}:enable='${enable}'` : base;
}

function buildFilters(): string {
  const parts: string[] = [];

  // Desk surface and its top edge.
  parts.push(box(0, 1300, 1080, 620, "0x3a2a1a"));
  parts.push(box(0, 1300, 1080, 8, "0x5a4028"));

  // Left monitor: bezel, screen, stand, base.
  parts.push(box(80, 280, 440, 280, "0x0a0a0a"));
  parts.push(box(95, 295, 410, 250, "0x0e2a3f"));
  parts.push(box(280, 560, 40, 60, "0x0a0a0a"));
  parts.push(box(220, 615, 160, 12, "0x0a0a0a"));
  parts.push(text("workspace", "105", 302, 20, "0x9fb4c7", MONO));
  const lineWidths = [300, 360, 240, 330, 200, 290];
  const lineColors = ["0x35d0ba", "0x7dd87d", "0x9fb4c7"];
  for (let i = 0; i < lineWidths.length; i++) {
    parts.push(box(105, 336 + i * 30, lineWidths[i], 12, lineColors[i % lineColors.length], `gte(t,${(0.3 * i).toFixed(1)})`));
  }

  // Right monitor: bezel, screen, stand, base.
  parts.push(box(560, 280, 440, 280, "0x0a0a0a"));
  parts.push(box(575, 295, 410, 250, "0x0d1f0d"));
  parts.push(box(740, 560, 40, 60, "0x0a0a0a"));
  parts.push(box(680, 615, 160, 12, "0x0a0a0a"));
  // Terminal lines type in one by one while the second caption is up.
  parts.push(text("$ agent build --watch", "590", 312, 22, "0x7dd87d", MONO, "gte(t,3.5)"));
  parts.push(text("[ok] 305 entries shipped", "590", 348, 22, "0x9fb4c7", MONO, "gte(t,4.5)"));
  parts.push(text("$ agent post --x", "590", 384, 22, "0x7dd87d", MONO, "gte(t,5.5)"));
  parts.push(text("[..] uploading video.mp4", "590", 420, 22, "0x9fb4c7", MONO, "gte(t,6.5)"));
  parts.push(box(590, 462, 18, 26, "0x7dd87d", "lt(mod(t,1),0.6)"));

  // Cable snaking down from the left monitor to the desk.
  for (let i = 0; i <= 12; i++) {
    parts.push(box(300 + i * 6, 620 + i * 50, 10, 52, "0x111111"));
  }

  // Keyboard: base plus three rows of keys.
  parts.push(box(300, 1400, 480, 140, "0x1c1c1c"));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 10; c++) {
      const accent = r === 1 && c === 9;
      parts.push(box(318 + c * 44, 1418 + r * 40, 36, 28, accent ? "0x35d0ba" : "0x333333"));
    }
  }

  // Coffee mug with steam.
  parts.push(box(860, 1420, 100, 130, "0x7a3b12"));
  parts.push(box(960, 1450, 28, 60, "0x7a3b12"));
  parts.push(box(868, 1428, 84, 12, "0x2b1608"));
  parts.push(box(890, 1380, 6, 32, "white@0.35"));
  parts.push(box(920, 1372, 6, 40, "white@0.35"));

  // Small plant in a pot.
  parts.push(box(120, 1440, 110, 110, "0x8a5a2b"));
  parts.push(box(140, 1360, 10, 80, "0x2e7d32"));
  parts.push(box(165, 1350, 10, 90, "0x3a9e40"));
  parts.push(box(190, 1365, 10, 75, "0x2e7d32"));

  // Captions, one per beat of the video.
  parts.push(text("This is where my AI agent works.", "(w-text_w)/2", 800, 46, "white", SANS, "lt(t,3.5)"));
  parts.push(text("Two screens. One terminal. Zero sleep.", "(w-text_w)/2", 800, 46, "white", SANS, "between(t,3.5,7)"));
  parts.push(text("It builds while I sleep.", "(w-text_w)/2", 800, 46, "white", SANS, "gte(t,7)"));
  parts.push(text("my agent desk - always on", "(w-text_w)/2", 1700, 28, "0x9fb4c7", SANS));

  return parts.join(",");
}

function main(): void {
  mkdirSync(OUT, { recursive: true });
  const postJson = path.join(REPO, "POST.json");
  if (!existsSync(postJson)) {
    throw new Error("POST.json not found at repo root: " + postJson);
  }
  // Fail fast on a bad post file instead of rendering 10s of video first.
  const postText = readFileSync(postJson, "utf8");
  let post: { url: string };
  try {
    post = JSON.parse(postText) as { url: string };
  } catch {
    throw new Error("POST.json is not valid JSON: " + postJson);
  }
  if (typeof post.url !== "string" || !/^https:\/\/(x\.com|twitter\.com)\//.test(post.url)) {
    throw new Error("POST.json must name an x.com or twitter.com post url: " + postJson);
  }

  const videoPath = path.join(OUT, "video.mp4");
  const filters = buildFilters();
  const args = [
    "-y",
    "-f", "lavfi",
    "-i", `color=c=0x0b1020:s=${WIDTH}x${HEIGHT}:r=${FPS}:d=${SECONDS}`,
    "-f", "lavfi",
    "-i", "anullsrc=r=44100:cl=stereo",
    "-t", String(SECONDS),
    "-filter_complex", `[0:v]${filters},format=yuv420p[v]`,
    "-map", "[v]",
    "-map", "1:a",
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "20",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart",
    "-metadata", "creation_time=2026-12-01T00:00:00.000Z",
    "-video_track_timescale", String(FPS),
    videoPath,
  ];
  try {
    execFileSync("ffmpeg", args, { stdio: "pipe" });
  } catch (err: any) {
    const detail = err && err.stderr ? String(err.stderr).slice(-2000) : String(err);
    throw new Error("ffmpeg failed: " + detail);
  }

  copyFileSync(postJson, path.join(OUT, "POST.json"));

  const bytes = readFileSync(videoPath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const postJsonOut = path.join(OUT, "POST.json");
  console.log(JSON.stringify({
    video: videoPath,
    postJson: postJsonOut,
    bytes: bytes.length,
    sha256,
    seconds: SECONDS,
    width: WIDTH,
    height: HEIGHT,
    post,
  }));
}

main();
