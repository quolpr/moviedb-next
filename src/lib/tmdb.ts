import { SocksProxyAgent } from "socks-proxy-agent";
import https from "node:https";

const TMDB_API_KEY = "1dc4498dc0b2499a99bc4333dca2f7b2";
const TMDB_API_URL =
  "https://api.themoviedb.org/3/find/%s?api_key=%s&external_source=imdb_id&language=%s";
const BASE_IMAGE_URL = "https://image.tmdb.org/t/p/w500/";
const PROXY_ADDRESS = "socks5h://32f1fwfwef:r123ifjqwieruhw@62.60.217.150:81";

const agent = new SocksProxyAgent(PROXY_ADDRESS);

function httpsGet(url: string): Promise<{ status: number; body: Buffer }> {
  return new Promise((resolve, reject) => {
    https
      .get(url, { agent }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks) }),
        );
        res.on("error", reject);
      })
      .on("error", reject);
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
  return new Promise((resolve, reject) => {
    https
      .get(url, { agent }, (res) => {
        resolve({ status: res.statusCode ?? 0, stream: res });
      })
      .on("error", reject);
  });
}

export { agent as proxyAgent };
