import { requestExternalBuffer, requestExternalStream } from "@/lib/external-http";
import { getActiveProxyUrl } from "@/lib/proxy-settings";

const TMDB_API_KEY = "1dc4498dc0b2499a99bc4333dca2f7b2";
const TMDB_API_URL =
  "https://api.themoviedb.org/3/find/%s?api_key=%s&external_source=imdb_id&language=%s";
const BASE_IMAGE_URL = "https://image.tmdb.org/t/p/w500/";
const REQUEST_TIMEOUT_MS = 10_000;

async function httpsGet(url: string) {
  return requestExternalBuffer(url, {
    proxyUrl: await getActiveProxyUrl(),
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
}

export type TMDBResponse = {
  movie_results: Record<string, unknown>[];
  person_results: Record<string, unknown>[];
  tv_results: Record<string, unknown>[];
  tv_episode_results: Record<string, unknown>[];
  tv_season_results: Record<string, unknown>[];
};

export type FlatResult = {
  imdb_id: string;
  type: string;
  [key: string]: unknown;
};

function buildFindUrl(imdbId: string, lang: string): string {
  return TMDB_API_URL.replace("%s", imdbId)
    .replace("%s", TMDB_API_KEY)
    .replace("%s", lang);
}

export function buildImageUrl(path: string): string {
  return BASE_IMAGE_URL + path;
}

function flattenResults(imdbId: string, response: TMDBResponse): FlatResult[] {
  const results: FlatResult[] = [];

  for (const item of response.movie_results || []) {
    results.push({ imdb_id: imdbId, type: "movie", ...item });
  }
  for (const item of response.person_results || []) {
    results.push({ imdb_id: imdbId, type: "person", ...item });
  }
  for (const item of response.tv_results || []) {
    results.push({ imdb_id: imdbId, type: "tv", ...item });
  }
  for (const item of response.tv_episode_results || []) {
    results.push({ imdb_id: imdbId, type: "tv_episode", ...item });
  }
  for (const item of response.tv_season_results || []) {
    results.push({ imdb_id: imdbId, type: "tv_season", ...item });
  }

  return results;
}

export async function fetchTMDB(
  imdbId: string,
  lang: string = "en",
): Promise<FlatResult[]> {
  const url = buildFindUrl(imdbId, lang);
  const { status, body } = await httpsGet(url);

  if (status !== 200) {
    throw new Error(`TMDB API error: ${status}`);
  }

  const data: TMDBResponse = JSON.parse(body.toString());
  return flattenResults(imdbId, data);
}

export async function fetchImage(
  imagePath: string,
): Promise<{ status: number; body: Buffer }> {
  const url = buildImageUrl(imagePath);
  return httpsGet(url);
}

export function fetchImageStream(
  imagePath: string,
): Promise<{ status: number; stream: import("node:http").IncomingMessage }> {
  const url = buildImageUrl(imagePath);
  return getActiveProxyUrl().then(async (proxyUrl) => {
    const stream = await requestExternalStream(url, {
      proxyUrl,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
    return { status: stream.statusCode ?? 0, stream };
  });
}
