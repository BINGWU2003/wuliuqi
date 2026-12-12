import type { GameKey, PublicShopAccount } from "@wuliuqi/types";
import { COLLECTIONS_META, isCollectionHandle } from "./config";

export const BROWSE_SNAPSHOT_STORAGE_KEY = "wuliuqi-shop-browse-snapshots";
export const BROWSE_ORIGIN_STORAGE_KEY = "wuliuqi-shop-browse-return-origin";
export const BROWSE_ORIGIN_CHANGE_EVENT = "wuliuqi:browse-origin-changed";

export const BROWSE_SNAPSHOT_TTL_MS = 15 * 60 * 1000;
export const MAX_BROWSE_SNAPSHOTS = 8;
export const RESTORE_INTENT_TTL_MS = 15 * 1000;
export const CARD_HIGHLIGHT_DURATION_MS = 1800;

export interface BrowseCatalogState {
  accounts: PublicShopAccount[];
  page: number;
  total: number;
  totalPages: number;
}

export interface BrowseListSnapshot {
  anchorCardId?: string;
  catalog?: BrowseCatalogState;
  savedAt: number;
  scrollY: number;
  url: string;
  viewportWidth: number;
}

export interface BrowseReturnOrigin {
  cursor: number;
  label: string;
  savedAt: number;
  trail: string[];
  url: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
}

type RestoreSource = "popstate" | "return-button";

interface PendingRestoreIntent {
  armedAt: number;
  source: RestoreSource;
  url: string;
}

const memorySnapshots = new Map<string, BrowseListSnapshot>();
let pendingRestoreIntent: PendingRestoreIntent | null = null;
let backForwardConsumed = false;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function getAccountCardId(gameKey: GameKey, id: number): string {
  return `account-card-${gameKey}-${id}`;
}

export function normalizeBrowseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();

  if (!trimmed) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "http://shop.local");
    const pathname =
      parsed.pathname.length > 1 && parsed.pathname.endsWith("/")
        ? parsed.pathname.slice(0, -1)
        : parsed.pathname || "/";
    const sortedEntries = Array.from(parsed.searchParams.entries()).sort(
      ([keyA, valueA], [keyB, valueB]) =>
        keyA === keyB ? valueA.localeCompare(valueB) : keyA.localeCompare(keyB),
    );
    const normalizedSearch = new URLSearchParams(sortedEntries).toString();

    return normalizedSearch ? `${pathname}?${normalizedSearch}` : pathname;
  } catch {
    return trimmed;
  }
}

export function normalizePathname(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, "http://shop.local");
    return parsed.pathname.length > 1 && parsed.pathname.endsWith("/")
      ? parsed.pathname.slice(0, -1)
      : parsed.pathname || "/";
  } catch {
    return rawUrl.split("?")[0] || "/";
  }
}

export function isAccountDetailPath(url: string): boolean {
  const pathname = normalizePathname(url);
  return /^\/accounts\/[^/]+\/\d+$/.test(pathname);
}

export function isSupportedListPath(url: string): boolean {
  const pathname = normalizePathname(url);
  return (
    pathname === "/" ||
    pathname === "/search" ||
    /^\/collections\/[^/]+$/.test(pathname)
  );
}

export function getListReturnLabel(url: string): string {
  const pathname = normalizePathname(url);

  if (pathname === "/") {
    return "返回首页";
  }

  if (pathname === "/search") {
    return "返回搜索结果";
  }

  const collectionMatch = pathname.match(/^\/collections\/([^/]+)$/);
  const handle = collectionMatch?.[1];

  if (handle && isCollectionHandle(handle)) {
    if (handle === "all") {
      return "返回全部账号";
    }

    return `返回 ${COLLECTIONS_META[handle].shortTitle} 列表`;
  }

  return "返回列表";
}

export function getCurrentRelativeUrl(): string {
  if (typeof window === "undefined") {
    return "/";
  }

  return normalizeBrowseUrl(
    `${window.location.pathname}${window.location.search}`,
  );
}

function isValidCatalogState(value: unknown): value is BrowseCatalogState {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    Array.isArray(candidate.accounts) &&
    typeof candidate.page === "number" &&
    Number.isFinite(candidate.page) &&
    candidate.page >= 1 &&
    typeof candidate.total === "number" &&
    Number.isFinite(candidate.total) &&
    candidate.total >= 0 &&
    typeof candidate.totalPages === "number" &&
    Number.isFinite(candidate.totalPages) &&
    candidate.totalPages >= 0
  );
}

function isValidSnapshot(value: unknown): value is BrowseListSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.url === "string" &&
    typeof candidate.scrollY === "number" &&
    Number.isFinite(candidate.scrollY) &&
    candidate.scrollY >= 0 &&
    typeof candidate.viewportWidth === "number" &&
    Number.isFinite(candidate.viewportWidth) &&
    candidate.viewportWidth >= 0 &&
    typeof candidate.savedAt === "number" &&
    Number.isFinite(candidate.savedAt) &&
    (candidate.anchorCardId === undefined ||
      typeof candidate.anchorCardId === "string") &&
    (candidate.catalog === undefined || isValidCatalogState(candidate.catalog))
  );
}

function isValidReturnOrigin(value: unknown): value is BrowseReturnOrigin {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.url === "string" &&
    typeof candidate.label === "string" &&
    typeof candidate.savedAt === "number" &&
    Number.isFinite(candidate.savedAt) &&
    typeof candidate.cursor === "number" &&
    Number.isInteger(candidate.cursor) &&
    Array.isArray(candidate.trail) &&
    candidate.trail.length >= 2 &&
    candidate.trail.every((item) => typeof item === "string")
  );
}

function readStoredSnapshots(
  storage: StorageLike | null,
  now: number,
): BrowseListSnapshot[] {
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(BROWSE_SNAPSHOT_STORAGE_KEY);

    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(isValidSnapshot)
      .filter((item) => now - item.savedAt <= BROWSE_SNAPSHOT_TTL_MS)
      .slice(-MAX_BROWSE_SNAPSHOTS);
  } catch {
    return [];
  }
}

function writeStoredSnapshots(
  storage: StorageLike | null,
  snapshots: BrowseListSnapshot[],
): void {
  if (!storage) {
    return;
  }

  const bounded = snapshots.slice(-MAX_BROWSE_SNAPSHOTS);

  if (bounded.length === 0) {
    try {
      storage.removeItem(BROWSE_SNAPSHOT_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
    return;
  }

  for (let start = 0; start < bounded.length; start += 1) {
    const slice = bounded.slice(start);

    try {
      storage.setItem(BROWSE_SNAPSHOT_STORAGE_KEY, JSON.stringify(slice));
      return;
    } catch {
      // Retry with fewer entries if sessionStorage quota is exceeded.
    }
  }

  const latest = bounded[bounded.length - 1];

  if (latest) {
    try {
      const compact: BrowseListSnapshot = {
        anchorCardId: latest.anchorCardId,
        savedAt: latest.savedAt,
        scrollY: latest.scrollY,
        url: latest.url,
        viewportWidth: latest.viewportWidth,
      };
      storage.setItem(BROWSE_SNAPSHOT_STORAGE_KEY, JSON.stringify([compact]));
    } catch {
      // Ignore storage failures when private mode or quota prevents writes.
    }
  }
}

function pruneMemorySnapshots(now: number): void {
  for (const [key, item] of memorySnapshots.entries()) {
    if (now - item.savedAt > BROWSE_SNAPSHOT_TTL_MS) {
      memorySnapshots.delete(key);
    }
  }

  while (memorySnapshots.size > MAX_BROWSE_SNAPSHOTS) {
    const oldestKey = memorySnapshots.keys().next().value;
    if (!oldestKey) {
      break;
    }
    memorySnapshots.delete(oldestKey);
  }
}

export function saveBrowseSnapshot(
  snapshot: Omit<BrowseListSnapshot, "savedAt"> & { savedAt?: number },
  options?: { now?: number; storage?: StorageLike | null },
): BrowseListSnapshot {
  const now = options?.now ?? Date.now();
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();
  const normalizedUrl = normalizeBrowseUrl(snapshot.url);
  const entry: BrowseListSnapshot = {
    ...snapshot,
    savedAt: snapshot.savedAt ?? now,
    scrollY: Math.max(0, Math.round(snapshot.scrollY)),
    url: normalizedUrl,
    viewportWidth: Math.max(0, Math.round(snapshot.viewportWidth)),
  };

  pruneMemorySnapshots(now);
  memorySnapshots.delete(normalizedUrl);
  memorySnapshots.set(normalizedUrl, entry);
  pruneMemorySnapshots(now);

  const stored = readStoredSnapshots(storage, now).filter(
    (item) => normalizeBrowseUrl(item.url) !== normalizedUrl,
  );
  stored.push(entry);
  writeStoredSnapshots(storage, stored);

  return entry;
}

export function getBrowseSnapshot(
  rawUrl: string,
  options?: { now?: number; storage?: StorageLike | null },
): BrowseListSnapshot | null {
  const now = options?.now ?? Date.now();
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();
  const normalizedUrl = normalizeBrowseUrl(rawUrl);

  pruneMemorySnapshots(now);
  const memoryHit = memorySnapshots.get(normalizedUrl);

  if (memoryHit && now - memoryHit.savedAt <= BROWSE_SNAPSHOT_TTL_MS) {
    return memoryHit;
  }

  const stored = readStoredSnapshots(storage, now);
  const found = stored.find(
    (item) => normalizeBrowseUrl(item.url) === normalizedUrl,
  );

  if (!found) {
    return null;
  }

  memorySnapshots.set(normalizedUrl, found);
  pruneMemorySnapshots(now);
  return found;
}

export function clearBrowseSnapshot(
  rawUrl: string,
  options?: { now?: number; storage?: StorageLike | null },
): void {
  const now = options?.now ?? Date.now();
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();
  const normalizedUrl = normalizeBrowseUrl(rawUrl);

  memorySnapshots.delete(normalizedUrl);

  const stored = readStoredSnapshots(storage, now).filter(
    (item) => normalizeBrowseUrl(item.url) !== normalizedUrl,
  );
  writeStoredSnapshots(storage, stored);
}

export function armListRestore(
  rawUrl: string,
  source: RestoreSource,
  now = Date.now(),
): void {
  pendingRestoreIntent = {
    armedAt: now,
    source,
    url: normalizeBrowseUrl(rawUrl),
  };
}

export function getPendingListRestore(
  now = Date.now(),
): PendingRestoreIntent | null {
  if (!pendingRestoreIntent) {
    return null;
  }

  if (now - pendingRestoreIntent.armedAt > RESTORE_INTENT_TTL_MS) {
    pendingRestoreIntent = null;
    return null;
  }

  return pendingRestoreIntent;
}

export function clearPendingListRestore(): void {
  pendingRestoreIntent = null;
}

function getDocumentNavigationType(): string | null {
  if (typeof window === "undefined" || typeof performance === "undefined") {
    return null;
  }

  try {
    const entries = performance.getEntriesByType("navigation");
    const first = entries[0] as PerformanceNavigationTiming | undefined;
    return first?.type ?? null;
  } catch {
    return null;
  }
}

export function consumeListRestoreSnapshot(
  rawUrl: string,
  options?: {
    navigationType?: string | null;
    now?: number;
    storage?: StorageLike | null;
  },
): BrowseListSnapshot | null {
  const now = options?.now ?? Date.now();
  const normalizedUrl = normalizeBrowseUrl(rawUrl);
  const intent = getPendingListRestore(now);
  const navType =
    options?.navigationType !== undefined
      ? options.navigationType
      : getDocumentNavigationType();

  const matchedIntent = intent !== null && intent.url === normalizedUrl;
  const matchedHardBackForward =
    !backForwardConsumed && navType === "back_forward";

  if (!matchedIntent && !matchedHardBackForward) {
    return null;
  }

  if (matchedIntent) {
    pendingRestoreIntent = null;
  }

  if (matchedHardBackForward) {
    backForwardConsumed = true;
  }

  return getBrowseSnapshot(normalizedUrl, {
    now,
    storage: options?.storage,
  });
}

function dispatchOriginChanged(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new Event(BROWSE_ORIGIN_CHANGE_EVENT));
}

export function getBrowseReturnOrigin(options?: {
  now?: number;
  storage?: StorageLike | null;
}): BrowseReturnOrigin | null {
  const now = options?.now ?? Date.now();
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();

  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(BROWSE_ORIGIN_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);

    if (!isValidReturnOrigin(parsed)) {
      storage.removeItem(BROWSE_ORIGIN_STORAGE_KEY);
      return null;
    }

    if (now - parsed.savedAt > BROWSE_SNAPSHOT_TTL_MS) {
      storage.removeItem(BROWSE_ORIGIN_STORAGE_KEY);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function writeReturnOrigin(
  origin: BrowseReturnOrigin | null,
  storage: StorageLike | null,
): void {
  if (!storage) {
    return;
  }

  try {
    if (!origin) {
      storage.removeItem(BROWSE_ORIGIN_STORAGE_KEY);
    } else {
      storage.setItem(BROWSE_ORIGIN_STORAGE_KEY, JSON.stringify(origin));
    }
    dispatchOriginChanged();
  } catch {
    // Ignore storage failures.
  }
}

export function clearBrowseReturnOrigin(options?: {
  storage?: StorageLike | null;
}): void {
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();
  writeReturnOrigin(null, storage);
}

export function recordListToDetailTransition(
  listUrl: string,
  detailUrl: string,
  options?: { now?: number; storage?: StorageLike | null },
): BrowseReturnOrigin {
  const now = options?.now ?? Date.now();
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();
  const normalizedListUrl = normalizeBrowseUrl(listUrl);
  const detailPath = normalizePathname(detailUrl);
  const origin: BrowseReturnOrigin = {
    cursor: 1,
    label: getListReturnLabel(normalizedListUrl),
    savedAt: now,
    trail: [normalizedListUrl, detailPath],
    url: normalizedListUrl,
  };

  writeReturnOrigin(origin, storage);
  return origin;
}

export function syncReturnOriginOnRouteChange(
  rawUrl: string,
  options?: {
    isInitialHardNavigate?: boolean;
    isPopState?: boolean;
    now?: number;
    storage?: StorageLike | null;
  },
): BrowseReturnOrigin | null {
  const now = options?.now ?? Date.now();
  const storage =
    options?.storage !== undefined ? options.storage : getDefaultStorage();
  const isPopState = options?.isPopState ?? false;
  const isInitialHardNavigate = options?.isInitialHardNavigate ?? false;

  if (!isAccountDetailPath(rawUrl)) {
    const existing = getBrowseReturnOrigin({ now, storage });
    if (existing) {
      writeReturnOrigin(null, storage);
    }
    return null;
  }

  const detailPath = normalizePathname(rawUrl);
  const existing = getBrowseReturnOrigin({ now, storage });

  if (!existing) {
    return null;
  }

  if (existing.cursor >= 1 && existing.trail[existing.cursor] === detailPath) {
    return existing;
  }

  if (isInitialHardNavigate) {
    writeReturnOrigin(null, storage);
    return null;
  }

  if (isPopState) {
    if (
      existing.cursor > 1 &&
      existing.trail[existing.cursor - 1] === detailPath
    ) {
      const updated: BrowseReturnOrigin = {
        ...existing,
        cursor: existing.cursor - 1,
        savedAt: now,
      };
      writeReturnOrigin(updated, storage);
      return updated;
    }

    if (
      existing.cursor >= 1 &&
      existing.cursor + 1 < existing.trail.length &&
      existing.trail[existing.cursor + 1] === detailPath
    ) {
      const updated: BrowseReturnOrigin = {
        ...existing,
        cursor: existing.cursor + 1,
        savedAt: now,
      };
      writeReturnOrigin(updated, storage);
      return updated;
    }

    const fallback: BrowseReturnOrigin = {
      ...existing,
      cursor: -1,
      savedAt: now,
    };
    writeReturnOrigin(fallback, storage);
    return fallback;
  }

  if (existing.cursor >= 1) {
    const nextTrail = [
      ...existing.trail.slice(0, existing.cursor + 1),
      detailPath,
    ];
    const updated: BrowseReturnOrigin = {
      ...existing,
      cursor: nextTrail.length - 1,
      savedAt: now,
      trail: nextTrail,
    };
    writeReturnOrigin(updated, storage);
    return updated;
  }

  const updated: BrowseReturnOrigin = {
    ...existing,
    savedAt: now,
  };
  writeReturnOrigin(updated, storage);
  return updated;
}

export function restoreBrowseViewportPosition(
  snapshot: BrowseListSnapshot,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let cancelled = false;
  let raf1: number | null = null;
  let raf2: number | null = null;
  let highlightTimer: number | null = null;
  let highlightedElement: HTMLElement | null = null;

  const cancelFollowUps = () => {
    cancelled = true;
    if (raf1 !== null) {
      window.cancelAnimationFrame(raf1);
      raf1 = null;
    }
    if (raf2 !== null) {
      window.cancelAnimationFrame(raf2);
      raf2 = null;
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "PageDown" ||
      event.key === "PageUp" ||
      event.key === "Home" ||
      event.key === "End" ||
      event.key === " "
    ) {
      cancelFollowUps();
    }
  };

  const applyScroll = () => {
    if (cancelled) {
      return;
    }

    const widthChanged =
      snapshot.viewportWidth > 0 &&
      Math.abs(window.innerWidth - snapshot.viewportWidth) >= 2;
    const anchorElement = snapshot.anchorCardId
      ? document.getElementById(snapshot.anchorCardId)
      : null;

    if (widthChanged && anchorElement) {
      anchorElement.scrollIntoView({ behavior: "instant", block: "center" });
      return;
    }

    const maxScrollY = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );

    if (anchorElement && snapshot.scrollY > maxScrollY + 80) {
      anchorElement.scrollIntoView({ behavior: "instant", block: "center" });
      return;
    }

    window.scrollTo({
      behavior: "instant",
      left: 0,
      top: Math.min(snapshot.scrollY, maxScrollY),
    });
  };

  window.addEventListener("wheel", cancelFollowUps, {
    once: true,
    passive: true,
  });
  window.addEventListener("touchstart", cancelFollowUps, {
    once: true,
    passive: true,
  });
  window.addEventListener("pointerdown", cancelFollowUps, {
    once: true,
    passive: true,
  });
  window.addEventListener("keydown", handleKeyDown, { passive: true });

  applyScroll();

  raf1 = window.requestAnimationFrame(() => {
    applyScroll();
    raf2 = window.requestAnimationFrame(() => {
      applyScroll();
    });
  });

  if (snapshot.anchorCardId) {
    const anchorElement = document.getElementById(snapshot.anchorCardId);

    if (anchorElement) {
      highlightedElement = anchorElement;
      anchorElement.dataset.returnHighlight = "true";
      highlightTimer = window.setTimeout(() => {
        if (highlightedElement?.dataset.returnHighlight === "true") {
          delete highlightedElement.dataset.returnHighlight;
        }
      }, CARD_HIGHLIGHT_DURATION_MS);
    }
  }

  return () => {
    cancelFollowUps();
    window.removeEventListener("wheel", cancelFollowUps);
    window.removeEventListener("touchstart", cancelFollowUps);
    window.removeEventListener("pointerdown", cancelFollowUps);
    window.removeEventListener("keydown", handleKeyDown);

    if (highlightTimer !== null) {
      window.clearTimeout(highlightTimer);
    }

    if (highlightedElement?.dataset.returnHighlight === "true") {
      delete highlightedElement.dataset.returnHighlight;
    }
  };
}

export function __resetBrowsePositionForTest(): void {
  memorySnapshots.clear();
  pendingRestoreIntent = null;
  backForwardConsumed = false;
}
