export type KernelModelCaps = {
  maxCallsPerEvent: number;
  maxOutputTokens: number;
  dailyCalls: number;
  eventTimeoutMs: number;
  moduleDailyCalls?: Record<string, number>;
};
export type GlobalSettings = {
  timezone: string;
  wake?: { minIntervalMs: number };
  runTimeoutMinutes?: number | null;
  moduleModel?: KernelModelCaps | null;
  modelUsage?: { module: string; calls: number; inputTokens: number; outputTokens: number; unreportedCalls?: number }[];
};
export type SettingsView = { settings: GlobalSettings };

export type LoginMode = "login" | "setup" | "setup-link" | "bootstrap" | "error";

export type Approval = { id: string; action?: string; title: string; detail?: string | null; preview?: string | null; createdAt: string; moduleId?: string | null };
