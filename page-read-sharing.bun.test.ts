import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

test("bootstrap pages share the same cache entry as shell and settings reads", async () => {
  const client = new QueryClient();
  const queryKey = ["system", "pages", {}];
  const initial = [{ id: "bootstrap" }];
  client.setQueryData(queryKey, initial);
  let calls = 0;
  const queryFn = async () => { calls++; await Bun.sleep(10); return [{ id: "new-revision" }]; };
  expect(await client.fetchQuery({ queryKey, queryFn, staleTime: 30_000 })).toEqual(initial);
  expect(calls).toBe(0);
  await client.invalidateQueries({ queryKey });
  const [navigation, settings] = await Promise.all([client.fetchQuery({ queryKey, queryFn }), client.fetchQuery({ queryKey, queryFn })]);
  expect(navigation).toBe(settings);
  expect(navigation).toEqual([{ id: "new-revision" }]);
  expect(calls).toBe(1);
  client.clear();
  expect(client.getQueryData(queryKey)).toBeUndefined();
});
