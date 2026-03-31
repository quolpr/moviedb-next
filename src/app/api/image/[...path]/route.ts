import { fetchImage } from "@/lib/tmdb";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const imagePath = Array.isArray(path) ? path.join("/") : path;

  try {
    const res = await fetchImage(imagePath);

    if (!res.ok) {
      return new Response("Image not found", { status: 404 });
    }

    const body = await res.arrayBuffer();
    const contentType = res.headers.get("content-type") || "image/jpeg";

    return new Response(body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        Expires: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString(),
      },
    });
  } catch (err) {
    console.error("Image proxy error:", err);
    return new Response("Failed to fetch image", { status: 500 });
  }
}
