import "server-only";

import { eq } from "drizzle-orm";
import { appDb } from "@/db/app";
import { proxySettings } from "@/db/app-schema";

const PROXY_SETTINGS_ID = 1;
const SUPPORTED_PROXY_PROTOCOLS = new Set([
  "socks:",
  "socks4:",
  "socks4a:",
  "socks5:",
  "socks5h:",
]);

export type SerializedProxySettings = {
  enabled: boolean;
  configured: boolean;
  displayUrl: string | null;
  updatedAt: string | null;
};

type ProxySettingsUpdate = {
  enabled: boolean;
  proxyUrl?: string | null;
};

function normalizeProxyUrl(value: string) {
  const trimmed = value.trim();
  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid SOCKS proxy URL.");
  }

  if (!SUPPORTED_PROXY_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(
      "Proxy URL must use socks, socks4, socks4a, socks5, or socks5h.",
    );
  }

  if (!parsed.hostname) {
    throw new Error("Proxy URL must include a host.");
  }

  return parsed.toString();
}

function redactProxyUrl(value: string) {
  const parsed = new URL(value);

  if (parsed.password) {
    parsed.password = "********";
  }

  return decodeURIComponent(parsed.toString());
}

async function getProxySettingsRow() {
  return appDb.query.proxySettings.findFirst({
    where: eq(proxySettings.id, PROXY_SETTINGS_ID),
  });
}

function serializeProxySettings(
  row: Awaited<ReturnType<typeof getProxySettingsRow>>,
): SerializedProxySettings {
  return {
    enabled: row?.enabled ?? false,
    configured: Boolean(row?.proxyUrl),
    displayUrl: row?.proxyUrl ? redactProxyUrl(row.proxyUrl) : null,
    updatedAt: row?.updatedAt.toISOString() ?? null,
  };
}

export async function getProxySettings() {
  return serializeProxySettings(await getProxySettingsRow());
}

export async function getActiveProxyUrl() {
  const row = await getProxySettingsRow();
  return row?.enabled && row.proxyUrl ? row.proxyUrl : null;
}

export async function updateProxySettings(input: ProxySettingsUpdate) {
  const current = await getProxySettingsRow();
  const proxyUrl =
    input.proxyUrl === undefined
      ? (current?.proxyUrl ?? null)
      : input.proxyUrl === null
        ? null
        : normalizeProxyUrl(input.proxyUrl);

  if (input.enabled && !proxyUrl) {
    throw new Error("Configure a proxy URL before enabling the proxy.");
  }

  const updatedAt = new Date();

  await appDb
    .insert(proxySettings)
    .values({
      id: PROXY_SETTINGS_ID,
      enabled: input.enabled,
      proxyUrl,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: proxySettings.id,
      set: {
        enabled: input.enabled,
        proxyUrl,
        updatedAt,
      },
    });

  return serializeProxySettings({
    id: PROXY_SETTINGS_ID,
    enabled: input.enabled,
    proxyUrl,
    updatedAt,
  });
}
