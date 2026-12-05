import { expect, test } from "bun:test";
import { cacheSwagger } from "@wyattjoh/forgejo-mcp";

test("the swagger document is fetched once per ttl while other requests pass through", async () => {
  const calls: string[] = [];
  let clock = 0;
  const cached = cacheSwagger(
    async (input) => {
      calls.push(String(input));
      return new Response(`body of ${input}`, { headers: { "content-type": "application/json" } });
    },
    1000,
    () => clock,
  );
  const swagger = "https://forgejo.example/swagger.v1.json";
  for (let index = 0; index < 3; index++) {
    const response = await cached(swagger);
    expect(await response.text()).toBe(`body of ${swagger}`);
    expect(response.headers.get("content-type")).toBe("application/json");
  }
  await cached("https://forgejo.example/api/v1/user");
  await cached("https://forgejo.example/api/v1/user");
  expect(calls).toEqual([
    swagger,
    "https://forgejo.example/api/v1/user",
    "https://forgejo.example/api/v1/user",
  ]);
  clock = 1001;
  await cached(swagger);
  expect(calls.filter((url) => url === swagger)).toHaveLength(2);
});

test("a failed swagger answer is not cached", async () => {
  let calls = 0;
  const cached = cacheSwagger(async () => {
    calls++;
    return new Response("nope", { status: 500 });
  });
  await cached("https://forgejo.example/swagger.v1.json");
  await cached("https://forgejo.example/swagger.v1.json");
  expect(calls).toBe(2);
});
