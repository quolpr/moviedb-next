import "server-only";

import https from "node:https";
import type { IncomingMessage } from "node:http";
import { SocksProxyAgent } from "socks-proxy-agent";

const MAX_REDIRECTS = 5;

export async function requestExternalStream(
  url: string,
  {
    proxyUrl,
    timeoutMs,
  }: {
    proxyUrl: string | null;
    timeoutMs: number;
  },
): Promise<IncomingMessage> {
  const agent = proxyUrl ? new SocksProxyAgent(proxyUrl) : undefined;

  async function request(
    currentUrl: string,
    redirectsRemaining: number,
  ): Promise<IncomingMessage> {
    const parsedUrl = new URL(currentUrl);

    if (parsedUrl.protocol !== "https:") {
      throw new Error(`Unsupported external URL protocol: ${parsedUrl.protocol}`);
    }

    return new Promise((resolve, reject) => {
      const outgoing = https
        .get(parsedUrl, { agent, timeout: timeoutMs }, (response) => {
          const status = response.statusCode ?? 0;
          const location = response.headers.location;

          if (
            location &&
            status >= 300 &&
            status < 400 &&
            redirectsRemaining > 0
          ) {
            response.resume();
            request(
              new URL(location, parsedUrl).toString(),
              redirectsRemaining - 1,
            ).then(resolve, reject);
            return;
          }

          resolve(response);
        })
        .on("error", reject);

      outgoing.on("timeout", () => {
        outgoing.destroy(
          new Error(`External request timed out after ${timeoutMs}ms`),
        );
      });
    });
  }

  return request(url, MAX_REDIRECTS);
}

export async function requestExternalBuffer(
  url: string,
  options: {
    proxyUrl: string | null;
    timeoutMs: number;
  },
) {
  const response = await requestExternalStream(url, options);
  const chunks: Buffer[] = [];

  for await (const chunk of response) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return {
    status: response.statusCode ?? 0,
    body: Buffer.concat(chunks),
  };
}
