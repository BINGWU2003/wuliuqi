import type {
  GameKey,
  HomeGameFilter,
  PublicShopAccount,
} from "@wuliuqi/types";

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_ACCOUNT_LIST_ENTRIES = 20;

export interface AccountListSnapshot {
  accounts: PublicShopAccount[];
  page: number;
  savedAt: number;
  scrollY: number;
  total: number;
  totalPages: number;
}

export interface HomeFeaturedSnapshot {
  accountsByGame: Partial<Record<HomeGameFilter, PublicShopAccount[]>>;
  activeGame: HomeGameFilter;
  savedAt: number;
  scrollY: number;
}

export interface LastListOrigin {
  gameKey?: GameKey;
  href: string;
}

const accountListCache = new Map<string, AccountListSnapshot>();
let homeFeaturedCache: HomeFeaturedSnapshot | null = null;
let lastListOrigin: LastListOrigin | null = null;

function isBrowser() {
  return typeof window !== "undefined";
}

function isFresh(savedAt: number, now = Date.now()) {
  return now - savedAt <= CACHE_TTL_MS;
}

export function getAccountListSnapshot(
  cacheKey: string,
  now = Date.now(),
): AccountListSnapshot | null {
  if (!isBrowser()) {
    return null;
  }

  const entry = accountListCache.get(cacheKey);

  if (!entry) {
    return null;
  }

  if (!isFresh(entry.savedAt, now)) {
    accountListCache.delete(cacheKey);
    return null;
  }

  return entry;
}

export function setAccountListSnapshot(
  cacheKey: string,
  snapshot: Omit<AccountListSnapshot, "savedAt">,
  now = Date.now(),
) {
  if (!isBrowser()) {
    return;
  }

  if (accountListCache.has(cacheKey)) {
    accountListCache.delete(cacheKey);
  }

  accountListCache.set(cacheKey, {
    ...snapshot,
    savedAt: now,
  });

  while (accountListCache.size > MAX_ACCOUNT_LIST_ENTRIES) {
    const oldestKey = accountListCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    accountListCache.delete(oldestKey);
  }
}

export function updateAccountListScroll(cacheKey: string, scrollY: number) {
  if (!isBrowser()) {
    return;
  }

  const entry = accountListCache.get(cacheKey);

  if (!entry) {
    return;
  }

  entry.scrollY = Math.max(0, Math.round(scrollY));
}

export function getHomeFeaturedSnapshot(
  now = Date.now(),
): HomeFeaturedSnapshot | null {
  if (!isBrowser() || !homeFeaturedCache) {
    return null;
  }

  if (!isFresh(homeFeaturedCache.savedAt, now)) {
    homeFeaturedCache = null;
    return null;
  }

  return homeFeaturedCache;
}

export function setHomeFeaturedSnapshot(
  snapshot: Omit<HomeFeaturedSnapshot, "savedAt">,
  now = Date.now(),
) {
  if (!isBrowser()) {
    return;
  }

  homeFeaturedCache = {
    ...snapshot,
    savedAt: now,
  };
}

export function updateHomeFeaturedScroll(scrollY: number) {
  if (!isBrowser() || !homeFeaturedCache) {
    return;
  }

  homeFeaturedCache.scrollY = Math.max(0, Math.round(scrollY));
}

export function setLastListOrigin(origin: LastListOrigin | null) {
  if (!isBrowser()) {
    return;
  }

  lastListOrigin = origin;
}

export function getLastListOrigin(): LastListOrigin | null {
  if (!isBrowser()) {
    return null;
  }

  return lastListOrigin;
}

export function clearListStateCacheForTests() {
  accountListCache.clear();
  homeFeaturedCache = null;
  lastListOrigin = null;
}
