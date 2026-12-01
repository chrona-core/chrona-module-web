import { chmodSync, mkdirSync } from "node:fs";
import { assertWindowsPrivateStorage, ensureWindowsPrivateDirectory, secureWindowsGeneratedStorage } from "./windows-private-storage";

export function secureGeneratedPrivateFile(path: string) {
  if (process.platform === "win32") secureWindowsGeneratedStorage(path, false);
  else chmodSync(path, 0o600);
}
export function ensurePrivateDirectory(path: string) {
  if (process.platform === "win32") ensureWindowsPrivateDirectory(path);
  else mkdirSync(path, { recursive: true, mode: 0o700 });
}
export function assertPrivateStoragePath(path: string) {
  if (process.platform === "win32") assertWindowsPrivateStorage(path);
}
