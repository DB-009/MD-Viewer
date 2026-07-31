import { load } from "@tauri-apps/plugin-store";

export type LayoutPrefs = {
  leftWidth: number;
  rightWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
};

const STORE_FILE = "app-prefs.json";
const STORE_KEY = "layout";

export const LEFT_COLLAPSED_W = 52;
export const RIGHT_COLLAPSED_W = 40;
export const LEFT_MIN = 200;
export const LEFT_MAX = 480;
export const RIGHT_MIN = 220;
export const RIGHT_MAX = 420;
export const LEFT_DEFAULT = 280;
export const RIGHT_DEFAULT = 300;

const DEFAULTS: LayoutPrefs = {
  leftWidth: LEFT_DEFAULT,
  rightWidth: RIGHT_DEFAULT,
  leftCollapsed: false,
  rightCollapsed: false,
};

async function getStore() {
  return load(STORE_FILE, { autoSave: true });
}

export async function getLayoutPrefs(): Promise<LayoutPrefs> {
  const store = await getStore();
  const saved = (await store.get<Partial<LayoutPrefs>>(STORE_KEY)) ?? {};
  return {
    leftWidth: clamp(saved.leftWidth ?? DEFAULTS.leftWidth, LEFT_MIN, LEFT_MAX),
    rightWidth: clamp(
      saved.rightWidth ?? DEFAULTS.rightWidth,
      RIGHT_MIN,
      RIGHT_MAX,
    ),
    leftCollapsed: Boolean(saved.leftCollapsed),
    rightCollapsed: Boolean(saved.rightCollapsed),
  };
}

export async function saveLayoutPrefs(
  prefs: LayoutPrefs,
): Promise<LayoutPrefs> {
  const store = await getStore();
  const next: LayoutPrefs = {
    leftWidth: clamp(prefs.leftWidth, LEFT_MIN, LEFT_MAX),
    rightWidth: clamp(prefs.rightWidth, RIGHT_MIN, RIGHT_MAX),
    leftCollapsed: prefs.leftCollapsed,
    rightCollapsed: prefs.rightCollapsed,
  };
  await store.set(STORE_KEY, next);
  return next;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
