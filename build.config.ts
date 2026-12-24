import { browserAssets } from "./browser-assets.ts";

export const buildConfig = {
  "steps": [
    {
      "type": "bun",
      "target": "linux-x64",
      "toolchain": "1.4.5",
      "entry": "index.ts",
      "inputs": [
        "app-overview.ts",
        "attachments.ts",
        "browser-auth-middleware.ts",
        "browser-auth-store.ts",
        "browser-auth.ts",
        "bun.lock",
        "declarative-settings.ts",
        "extension-slots.ts",
        "file-preview.ts",
        "http.ts",
        "index.ts",
        "onboarding.ts",
        "package.json",
        "page-resources.ts",
        "page-transfer.ts",
        "pages.ts",
        "private-storage.ts",
        "provider-dashboard.ts",
        "request-peer.ts",
        "runtime-map.ts",
        "settings.ts",
        "today.ts",
        "web-assets.ts",
        "windows-private-storage.ts"
      ],
      "outputs": ["web-entry.ts"]
    },
    {
      "type": "bun",
      "target": "linux-x64",
      "toolchain": "1.4.5",
      "entry": "migrate-storage.ts",
      "inputs": [
        "bun.lock",
        "migrate-storage.ts",
        "package.json"
      ],
      "outputs": ["migrate-storage.ts"]
    },
    {
      "type": "bun",
      "target": "linux-x64",
      "toolchain": "1.4.5",
      "entry": "test.ts",
      "inputs": [
        "bun.lock",
        "package.json",
        "src/controls.tsx",
        "src/display.tsx",
        "src/locale.ts",
        "src/locales/en.json",
        "src/module-host.tsx",
        "src/overlay-container.tsx",
        "src/overlays.tsx",
        "src/page-layout.tsx",
        "src/picker.tsx",
        "src/pinned-apps.tsx",
        "src/router.tsx",
        "src/steward-ui.tsx",
        "src/system/action.ts",
        "src/system/activity.tsx",
        "src/system/adapter.ts",
        "src/system/apps.tsx",
        "src/system/components.tsx",
        "src/system/config-history.tsx",
        "src/system/credentials.tsx",
        "src/system/declarative-settings.tsx",
        "src/system/detail-types.ts",
        "src/system/detail.tsx",
        "src/system/diagnostics.tsx",
        "src/system/forms.tsx",
        "src/system/login.tsx",
        "src/system/module-status-page.tsx",
        "src/system/module-status.ts",
        "src/system/onboarding.tsx",
        "src/system/page.tsx",
        "src/system/password-forms.tsx",
        "src/system/provider-settings.tsx",
        "src/system/query.tsx",
        "src/system/registered-pages.ts",
        "src/system/runtime.ts",
        "src/system/generations.tsx",
        "src/system/settings-forms.tsx",
        "src/system/settings.tsx",
        "src/system/text.ts",
        "src/system/today.tsx",
        "src/system/update-settings.tsx",
        "src/ui.tsx",
        "src/workspace.tsx",
        "test-content.ts",
        "test-model-settings.ts",
        "test-settings-page.ts",
        "test-system-pages.ts",
        "test.ts"
      ],
      "outputs": ["test.ts"]
    }
  ],
  "assets": [
    ...browserAssets,
    {
      "path": "LICENSE",
      "sha256": "ec698798d97e2fdf85077e23eca23ec4ab31f3c205d7d84ffb8b686a4b4069e7"
    },
    {
      "path": "THIRD-PARTY-NOTICES.txt",
      "sha256": "4364b016048603ce718a4b12d8ced7f542de497a81b69e3887fa3643a01869db"
    }
  ]
};
