import { DEFAULT_GAME_KEY, GAME_KEY } from "@wuliuqi/types";
import type { GameKey, GameOption } from "@wuliuqi/types";

type Delegate = {
  aggregate(args: unknown): Promise<unknown>;
  count(args: unknown): Promise<number>;
  create(args: unknown): Promise<unknown>;
  delete(args: unknown): Promise<unknown>;
  findFirst(args: unknown): Promise<unknown>;
  findMany(args: unknown): Promise<unknown[]>;
  findUnique(args: unknown): Promise<unknown>;
  groupBy(args: unknown): Promise<unknown[]>;
  update(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<unknown>;
};

type GameClient = {
  codmAccount: Delegate;
  codmEmail: Delegate;
};

type GameConfig = GameOption & {
  accountCounterName: string;
  serialPrefix: string;
};

export const GAME_CONFIGS: Record<GameKey, GameConfig> = {
  [GAME_KEY.codm]: {
    key: GAME_KEY.codm,
    label: "CODM",
    shortLabel: "CODM",
    accountListPath: "/codm-account-page",
    accountCounterName: "CODM_ACCOUNT",
    serialPrefix: "#CODM-",
  },
};

export const GAME_OPTIONS = Object.values(GAME_CONFIGS);

export function normalizeGameKey(gameKey?: string | null): GameKey {
  if (gameKey != null && gameKey !== DEFAULT_GAME_KEY)
    throw new RangeError("不支持的游戏");
  return DEFAULT_GAME_KEY;
}

export function gameConfig(gameKey?: string | null): GameConfig {
  return GAME_CONFIGS[normalizeGameKey(gameKey)];
}

export function accountDelegate(client: unknown, gameKey?: string | null) {
  const gameClient = client as GameClient;

  normalizeGameKey(gameKey);
  return gameClient.codmAccount;
}

export function emailDelegate(client: unknown, gameKey?: string | null) {
  const gameClient = client as GameClient;

  normalizeGameKey(gameKey);
  return gameClient.codmEmail;
}
