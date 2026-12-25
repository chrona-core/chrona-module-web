import { defineModule } from "chrona";
import { z } from "zod";
import { browserAssets } from "./browser-assets.ts";

export default defineModule({
  name: "web",
  version: "0.1.0",
  description: "Chrona's web page: today, conversations and apps; its data API at /api/web makes routed calls for the user.",

  provides: { events: "1.0.0", pages: "1.1.0", access: "1.0.0" },

  runtime: { entry: "web-entry.ts", keepAlive: true, listen: ["/", "/api/web"], publicListen: ["/", "/api/web"] },

  permissions: { admin: true, uses: ["*"] },

  content: true,

  data: { schema: 2, migrate: "migrate-storage.ts", storage: { workspace: { kind: "tree", area: "data" } } },

  tools: {
    publish: {
      agent: "explicit",
      contract: "events",
      description: "Deliver an ephemeral event from the calling module to connected Web sessions.",
      visibility: ["modules"],
      idempotent: true,
      input: z.strictObject({
        topic: z.string().describe("Topic from 1 to 120 characters."),
        payload: z.looseObject({}).optional(),
        invalidate: z.array(z.string()).optional(),
      }),
      output: z.strictObject({ subscribers: z.int() }),
    },
    today: {
      contract: "pages",
      description: "The web application's overview, shared with owner clients.",
      visibility: ["kernel", "owner", "modules"],
      idempotent: true,
      input: z.strictObject({}),
      output: z.strictObject({
        generatedAt: z.string(),
        approvals: z.array(z.looseObject({ id: z.string(), title: z.string(), status: z.string(), createdAt: z.string() })),
        scheduleAvailable: z.boolean().optional(),
        notificationsAvailable: z.boolean().optional(),
        upcoming: z.array(z.looseObject({ label: z.string().nullable(), at: z.string() })),
        updates: z.array(z.looseObject({
            id: z.string(),
            moduleId: z.string().nullable(),
            title: z.string(),
            body: z.string(),
            feedback: z.string().nullable(),
            createdAt: z.string(),
          })),
        apps: z.array(z.looseObject({})),
        problems: z.array(z.looseObject({})),
        sessions: z.array(z.looseObject({ title: z.string().nullable(), status: z.string(), lastActivityAt: z.string() })),
        health: z.looseObject({ provider: z.looseObject({ available: z.boolean() }) }),
      }),
    },
    "remote-entry": {
      contract: "access",
      description: "Open or close the password-protected loopback Web entry for Device Access.",
      visibility: ["modules"],
      idempotent: true,
      agent: "never",
      input: z.strictObject({ origin: z.string().nullable(), cloudflare: z.boolean().optional() }),
      output: z.strictObject({ port: z.number().nullable() }),
    },
    "cloudflare-entry": {
      agent: "never",
      contract: "access",
      description: "Open or close the loopback Web entry for Device Access Cloudflare configuration without recording the origin input.",
      visibility: ["modules"],
      idempotent: true,
      retainInput: false,
      input: z.strictObject({ origin: z.string().nullable() }),
      output: z.strictObject({ port: z.number().nullable() }),
    },
    "page-set": {
      contract: "pages",
      description: "Register an executable React component and its scoped stylesheet for the active application version.",
      visibility: ["modules"],
      idempotent: true,
      agent: "never",
      input: z.strictObject({
        id: z.string().describe("Page slug, e.g. main"),
        title: z.string(),
        layout: z.enum(["document", "workspace"]).describe("document: centered max-width 64rem and padding; workspace: full main width without padding, still inside host navigation. Only shared Workspace computes remaining viewport height; arbitrary components must size themselves. Avoid fixed 900px/100vh assumptions. See web.catalog and UI-DEVELOPMENT.md.").optional(),
        content: z.strictObject({ tool: z.string() }).describe("Own visible tool accepting {ref}, returning null or {base64,mime} for bounded raster images; see web.catalog.").optional(),
        transfer: z.strictObject({ tool: z.string() }).describe("Own module-only tool issuing an authenticated file transfer grant for {action, ref, name?, mime?}.").optional(),
        javascript: z.string().describe("Module-authored ESM up to 256 KiB with a default React component. Imports may reference the browser import map or registered dependency files."),
        css: z.string().optional(),
        surface: z.enum(["page", "modal", "inline"]).describe("Defaults to page. Use page for apps.tab. Modal surfaces open separately. Inline surfaces render in a matching host slot.").optional(),
        match: z.union([
          z.strictObject({
            slot: z.enum(["files.open"]),
            extensions: z.array(z.string()),
            modes: z.array(z.enum(["preview", "edit"])),
          }),
          z.strictObject({ slot: z.enum(["chat.markdown-code"]), language: z.string() }),
          z.strictObject({ slot: z.enum(["chat.tool-result"]), tool: z.string() }),
          z.strictObject({
            slot: z.enum(["chat.commands"]),
            command: z.string().describe("2-41 lowercase letters, digits or hyphens, beginning with a letter"),
            conversationAction: z.boolean().optional(),
          }),
          z.strictObject({
            slot: z.enum([
              "chat.conversation-actions",
              "chat.file-preview",
              "chat.markdown-table",
              "chat.composer-footer",
              "chat.turn-footer",
              "chat.model-output-footer",
              "chat.floating-actions",
              "workspace.sidebar",
              "files.workspace",
              "apps.tab",
              "apps.home",
            ]),
          }),
        ]).describe("apps.tab contributes a page tab at /apps?tab=<module>/<id> and requires surface page or omission.").optional(),
        vendorCss: z.string().describe("Bundled dependency stylesheet scoped by Web.").optional(),
        vendorJavascript: z.looseObject({}).describe("Dependency ESM indexed by SDK-generated vendor filenames. Web validates filenames and JavaScript strings before registration.").optional(),
        props: z.looseObject({}).optional(),
        tools: z.array(z.string()).optional(),
        description: z.string().describe("Default display description, at most 160 characters.").optional(),
        localizations: z.strictObject({
          en: z.strictObject({ title: z.string().optional(), description: z.string().optional() }).optional(),
          "zh-CN": z.strictObject({ title: z.string().optional(), description: z.string().optional() }).optional(),
        }).describe("Optional title and description overrides by Web language, at most 80 and 160 characters respectively.").optional(),
        icon: z.string().describe("Lowercase application icon slug, at most 41 characters.").optional(),
      }),
      output: z.strictObject({ id: z.string(), revision: z.string() }),
    },
    "page-remove": {
      contract: "pages",
      description: "Remove one of the calling app's pages.",
      visibility: ["modules"],
      idempotent: true,
      agent: "never",
      input: z.strictObject({ id: z.string() }),
      output: z.strictObject({ removed: z.boolean() }),
    },
    pages: {
      agent: "explicit",
      contract: "pages",
      description: "The calling app's registered pages.",
      visibility: ["modules"],
      idempotent: true,
      input: z.strictObject({}),
      output: z.strictObject({
        items: z.array(z.strictObject({
            id: z.string(),
            title: z.string(),
            updatedAt: z.string(),
            description: z.string().describe("Display description, at most 160 characters.").optional(),
            icon: z.string().describe("Lowercase application icon slug, at most 41 characters.").optional(),
          })),
      }),
    },
    catalog: {
      contract: "pages",
      description: "Discover shared component props/events, UI development rules, and (when sdk: true) the active Web page builder and TypeScript declarations.",
      visibility: ["modules"],
      idempotent: true,
      input: z.strictObject({
        sdk: z.boolean().describe("When true, include active build-page.js, build-page.d.ts, web-ui.d.ts and runtimeImports for authoring workspaces.").optional(),
      }),
      output: z.strictObject({
        runtime: z.string(),
        components: z.array(z.string()),
        rules: z.array(z.string()),
        sdk: z.strictObject({
          buildPageJs: z.string(),
          buildPageDts: z.string(),
          webUiDts: z.string(),
          runtimeImports: z.record(z.string(), z.string()),
        }).optional(),
      }),
    },
  },

  build: {
    scripts: { "web-entry.ts": "index.ts" },
    assets: [
      ...browserAssets,
      "LICENSE",
      "THIRD-PARTY-NOTICES.txt",
    ],
    tests: ["test.ts"],
  },

  metadata: {
    schema: 1,
    title: "Web",
    titleZh: "网页界面",
    description: "在浏览器中访问 Chrona 应用、设置和活动。",
    descriptionEn: "Open the Chrona browser interface for apps, settings, and activity.",
    category: "Core",
    categoryZh: "核心组件",
    icon: "globe"
  },
});
