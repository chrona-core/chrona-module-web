export type ProviderModelItem = { id: string; label: string; effort: { options: string[]; default: string | null } | null };
export type Capabilities = { conversation: boolean; completion: boolean; images: boolean; resume: boolean };
type ModuleLink = { id: string; name: string };
export type ProviderItem = { id: string; name: string; moduleId: string; hash: string; available: boolean };
export type ProviderDriverCard = Omit<ProviderItem, "hash"> & {
  registered: boolean; driver: string; driverLabel: string; moduleName: string;
  statusState: "online" | "offline" | "disabled" | "missing_credentials"; statusReason?: string;
  capabilities: Capabilities; defaultModel: string | null; models: ProviderModelItem[]; modelsPending?: boolean; modelsTruncated?: boolean; modelsError?: string;
};
export type ProviderHostGroup = {
  key: string; locality: "local" | "remote"; hostId: string; hostName: string; hostname?: string; platform?: string;
  endpoint?: string; enabled?: boolean; tokenConfigured?: boolean; defaultCwd?: string;
  directoryPolicy?: { mode: "unrestricted" | "restricted"; allowedRoots: string[] }; manageModule?: ModuleLink;
  drivers: ProviderDriverCard[];
};
export type ProviderDashboardView = { preferred: string | null; chatModule: (ModuleLink & { base: { baseline: string; revision: string } }) | null; remoteModule: ModuleLink | null; items: ProviderItem[]; hosts: ProviderHostGroup[] };
