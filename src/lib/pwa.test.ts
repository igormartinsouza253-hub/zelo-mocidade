// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { applyAppUpdate, clearAppCaches } from "./pwa";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("clearAppCaches", () => {
  it("desregistra service workers e apaga caches do app, preservando mídia offline", async () => {
    const unregister = vi.fn().mockResolvedValue(true);
    const getRegistrations = vi.fn().mockResolvedValue([{ unregister }]);
    const deleteCache = vi.fn().mockResolvedValue(true);
    const keys = vi.fn().mockResolvedValue([
      "workbox-precache-v2",
      "zelo-offline-export-v1",
      "zelo-offline-media-v2",
    ]);

    vi.stubGlobal("navigator", { serviceWorker: { getRegistrations } });
    vi.stubGlobal("caches", { keys, delete: deleteCache });

    await clearAppCaches();

    expect(getRegistrations).toHaveBeenCalledOnce();
    expect(unregister).toHaveBeenCalledOnce();
    expect(deleteCache).toHaveBeenCalledWith("workbox-precache-v2");
    expect(deleteCache).toHaveBeenCalledWith("zelo-offline-export-v1");
    expect(deleteCache).not.toHaveBeenCalledWith("zelo-offline-media-v2");
  });
});

describe("applyAppUpdate", () => {
  it("limpa o cache antes de recarregar", async () => {
    const unregister = vi.fn().mockResolvedValue(true);
    const deleteCache = vi.fn().mockResolvedValue(true);
    const reload = vi.fn();

    vi.stubGlobal("navigator", {
      serviceWorker: { getRegistrations: vi.fn().mockResolvedValue([{ unregister }]) },
    });
    vi.stubGlobal("caches", {
      keys: vi.fn().mockResolvedValue(["workbox-precache-v2"]),
      delete: deleteCache,
    });

    await applyAppUpdate(reload);

    expect(deleteCache).toHaveBeenCalledWith("workbox-precache-v2");
    expect(reload).toHaveBeenCalledOnce();
  });
});
