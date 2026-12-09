import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const MEMBER_PHOTOS_BUCKET = "member-photos";

const PUBLIC_MARKER = `/storage/v1/object/public/${MEMBER_PHOTOS_BUCKET}/`;
const SIGNED_URL_TTL_SECONDS = 60 * 60;
const MAX_CACHE_ENTRIES = 300;

type PhotoCacheEntry = { url: string; expiresAt: number };

const photoCache = new Map<string, PhotoCacheEntry>();
const pendingRequests = new Map<string, Promise<string | null>>();

/**
 * Returns the storage path of a member photo.
 * The bucket is private, so the value stored in the database is either the old
 * public URL or the object path. Values from other buckets (signed URLs) return null.
 */
export function memberPhotoPath(value?: string | null): string | null {
  if (!value) return null;

  const markerIndex = value.indexOf(PUBLIC_MARKER);
  if (markerIndex >= 0) {
    return decodeURIComponent(value.slice(markerIndex + PUBLIC_MARKER.length).split("?")[0]);
  }

  if (/^https?:\/\//i.test(value)) return null;

  return value.replace(/^\/+/, "");
}

export function getCachedMemberPhotoUrl(value?: string | null): string | null {
  const path = memberPhotoPath(value);
  if (!path) return value ?? null;

  const entry = photoCache.get(path);
  if (entry && entry.expiresAt > Date.now()) return entry.url;

  return null;
}

export async function resolveMemberPhotoUrl(value?: string | null): Promise<string | null> {
  const path = memberPhotoPath(value);
  if (!path) return value ?? null;

  const cached = getCachedMemberPhotoUrl(value);
  if (cached) return cached;

  const pending = pendingRequests.get(path);
  if (pending) return pending;

  const request = supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS)
    .then(({ data, error }) => {
      if (error || !data?.signedUrl) {
        console.warn("[storagePhotos] Não foi possível assinar a URL da foto:", error);
        return value ?? null;
      }

      if (photoCache.size >= MAX_CACHE_ENTRIES) photoCache.clear();
      photoCache.set(path, {
        url: data.signedUrl,
        expiresAt: Date.now() + (SIGNED_URL_TTL_SECONDS - 60) * 1000,
      });

      return data.signedUrl;
    })
    .catch((error) => {
      console.warn("[storagePhotos] Falha ao assinar a URL da foto:", error);
      return value ?? null;
    })
    .finally(() => {
      pendingRequests.delete(path);
    });

  pendingRequests.set(path, request);
  return request;
}

export function useMemberPhotoUrl(value?: string | null): string | null {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => getCachedMemberPhotoUrl(value));

  useEffect(() => {
    let cancelled = false;

    const cached = getCachedMemberPhotoUrl(value);
    if (cached) {
      setResolvedUrl(cached);
      return () => {
        cancelled = true;
      };
    }

    setResolvedUrl(null);
    void resolveMemberPhotoUrl(value).then((url) => {
      if (!cancelled) setResolvedUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, [value]);

  return resolvedUrl;
}
