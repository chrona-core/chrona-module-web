import { expect, test as base, type APIRequestContext } from "@playwright/test";

export const viewports = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
] as const;

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https?:\/\//, route => {
      const url = new URL(route.request().url());
      return url.protocol === "http:" && url.hostname === "127.0.0.1" ? route.continue() : route.abort("blockedbyclient");
    });
    await use(context);
  },
});

export async function pageToolReference(request: APIRequestContext, api: string, module: string, id = "main") {
  const response = await request.get(`${api}/pages/${module}/${id}`);
  expect(response.ok(), await response.text()).toBe(true);
  const { revision } = await response.json();
  return { module, id, revision };
}

export { expect };
