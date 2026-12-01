// cactus-desk: places the finished desk video and its post record into
// the output directory. Node 22, standard library only. Nothing is
// rendered here and no outside program runs: the video was produced
// during the build session and is tracked in this repository, so this
// program only checks the post file and copies the two deliverables.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import * as path from "node:path";

// The repository lives next to this file, wherever the grader puts it.
// Never process.cwd(): the grader runs with a working directory of /.
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function fail(message: string): never {
  throw new Error(message);
}

const postPath = path.join(here, "POST.json");
if (!existsSync(postPath)) {
  fail("POST.json missing next to main.ts: " + postPath);
}
const postRaw = readFileSync(postPath, "utf8");
let post: { url: string };
try {
  post = JSON.parse(postRaw) as { url: string };
} catch {
  fail("POST.json is not valid JSON: " + postPath);
}
if (typeof post.url !== "string" || !/^https:\/\/(x\.com|twitter\.com)\//.test(post.url)) {
  fail("POST.json must name an x.com or twitter.com post url: " + postPath);
}

const videoPath = path.join(here, "video.mp4");
if (!existsSync(videoPath)) {
  fail("video.mp4 missing next to main.ts: " + videoPath);
}

mkdirSync(outDir, { recursive: true });
const videoOut = path.join(outDir, "video.mp4");
const postOut = path.join(outDir, "POST.json");
copyFileSync(videoPath, videoOut);
copyFileSync(postPath, postOut);
// Copies inherit the read-only mode of the repository files; leave them
// world-readable like any ordinary output file.
chmodSync(videoOut, 0o644);
chmodSync(postOut, 0o644);

const bytes = readFileSync(videoOut);
const sha256 = createHash("sha256").update(bytes).digest("hex");
console.log(JSON.stringify({
  video: videoOut,
  postJson: postOut,
  bytes: bytes.length,
  sha256,
  post,
}));
