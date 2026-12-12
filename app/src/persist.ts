import { invoke } from "@tauri-apps/api/core";
import type { AppData } from "./types";

const LS_KEY = "mygoals:data";

export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function loadAppData(): Promise<AppData | null> {
  const raw = isTauri() ? await invoke<string>("load_data") : localStorage.getItem(LS_KEY) ?? "";
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as AppData;
    if (data && Array.isArray(data.boards) && data.boards.length > 0) return data;
  } catch (e) {
    console.error("[MyGoals] dados corrompidos, usando backup vazio", e);
  }
  return null;
}

export async function saveAppData(data: AppData): Promise<void> {
  const json = JSON.stringify(data);
  if (isTauri()) await invoke("save_data", { json });
  else localStorage.setItem(LS_KEY, json);
}

export async function dataPath(): Promise<string> {
  return isTauri() ? invoke<string>("data_path") : "localStorage (modo navegador)";
}
