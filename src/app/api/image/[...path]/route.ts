import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fetchImageStream } from "@/lib/tmdb";

const CACHE_DIR = path.join(os.tmpdir(), "moviedb-image-cache");

function getCachePath(imagePath: string): string {
  // Replace slashes with dashes to flatten the path
  const safe = imagePath.replace(/[^a-zA-Z0-9._-]/g, "_");
  return path.join(CACHE_DIR, safe);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await params;
  const imagePath = Array.isArray(segments) ? segments.join("/") : segments;
  const cachePath = getCachePath(imagePath);

  // Serve from cache if available
  try {
    const stat = await fs.promises.stat(cachePath);
    if (stat.isFile()) {
      const fileStream = fs.createReadStream(cachePath);
      const webStream = Readable.toWeb(fileStream) as ReadableStream;
      return new Response(webStream, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "public, max-age=31536000, immutable",
          Expires: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString(),
        },
      });
    }
  } catch {
    // Cache miss, fetch from TMDB
  }

  try {
    const { status, stream } = await fetchImageStream(imagePath);

    if (status !== 200) {
      stream.destroy();
      return new Response("Image not found", { status: 404 });
    }

    // Ensure cache dir exists
    await fs.promises.mkdir(CACHE_DIR, { recursive: true });

    // Write to a temp file then rename for atomicity
    const tmpPath = cachePath + ".tmp." + Date.now();
    const fileWrite = fs.createWriteStream(tmpPath);
    const chunks: Buffer[] = [];

    // Tee the stream: collect in memory + write to disk
    await new Promise<void>((resolve, reject) => {
      stream.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
        fileWrite.write(chunk);
      });
      stream.on("end", () => {
        fileWrite.end(() => {
          fs.promises.rename(tmpPath, cachePath).then(resolve, resolve);
        });
      });
      stream.on("error", (err) => {
        fileWrite.destroy();
        fs.promises.unlink(tmpPath).catch(() => {});
        reject(err);
      });
    });

    return new Response(new Uint8Array(Buffer.concat(chunks)), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        Expires: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString(),
      },
    });
  } catch (err) {
    console.error("Image proxy error:", err);
    return new Response("Failed to fetch image", { status: 500 });
  }
}
