import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { database, testSecret } from "./helpers.js";
import { once } from "node:events";
test("production serves bundled assets, adds security headers, and marks the session cookie secure", async () => {
  const db = await database();
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "server/index.ts"],
    {
      env: {
        ...process.env,
        PORT: "3220",
        CRM_ORIGIN: "https://crm.example.com",
        CRM_ADMIN_EMAIL: "admin@example.com",
        CRM_ADMIN_PASSWORD: "production-test-password",
        DATABASE_URL: db.connectionString,
        BETTER_AUTH_SECRET: testSecret,
        NODE_ENV: "production",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Server startup timeout")),
        15000,
      );
      child.stdout.on("data", (chunk) => {
        if (String(chunk).includes("listening")) {
          clearTimeout(timeout);
          resolve();
        }
      });
      child.once("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`Server exited ${code}`));
      });
    });
    const html = await fetch("http://localhost:3220/");
    assert.equal(html.status, 200);
    assert.match(
      html.headers.get("content-security-policy")!,
      /frame-ancestors 'none'/,
    );
    assert.match(html.headers.get("strict-transport-security")!, /max-age=/);
    const text = await html.text();
    assert.match(text, /Six stages/);
    assert.match(text, /One clear pipeline/);
    for (const route of ["/product", "/pricing", "/contact"]) {
      const page = await fetch(`http://localhost:3220${route}`);
      assert.equal(page.status, 200);
      assert.match(await page.text(), /<main id="main-content"/);
    }
    for (const route of ["/inquire", "/book"]) {
      const publicPage = await fetch(`http://localhost:3220${route}`);
      assert.equal(publicPage.status, 200);
      assert.match(await publicPage.text(), /id="root"/);
    }
    const app = await fetch("http://localhost:3220/app");
    assert.equal(app.status, 200);
    assert.equal(app.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.match(await app.text(), /id="root"/);
    assert.equal(
      (await fetch("http://localhost:3220/missing-page")).status,
      404,
    );
    assert.equal(
      (await fetch("http://localhost:3220/sitemap.xml")).headers.get(
        "content-type",
      ),
      "application/xml",
    );
    const asset = text.match(/src="(\/assets\/[^"]+\.js)"/);
    assert.ok(asset);
    assert.equal((await fetch(`http://localhost:3220${asset[1]}`)).status, 200);
    assert.equal(
      (await fetch("http://localhost:3220/server/index.ts")).status,
      404,
    );
    const login = await fetch("http://localhost:3220/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        Origin: "https://crm.example.com",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "admin@example.com",
        password: "production-test-password",
      }),
    });
    assert.equal(login.status, 200);
    assert.match(login.headers.get("set-cookie")!, /; Secure/);
  } finally {
    child.kill("SIGTERM");
    await once(child, "exit");
    await db.close();
  }
});

test("Vercel rewrites reach the API handler without starting its own listener or mail worker", async () => {
  const db = await database();
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      `import {createServer} from "node:http";
    import handler from "./api/handler.ts";
    const server=createServer(handler);
    server.listen(0,"127.0.0.1",()=>console.log(server.address().port));`,
    ],
    {
      env: {
        ...process.env,
        VERCEL: "1",
        CRM_ORIGIN: "https://glasscrm.example.com",
        DATABASE_URL: db.connectionString,
        BETTER_AUTH_SECRET: testSecret,
        CRON_SECRET: "test-cron-secret-is-long-enough-123456",
        NODE_ENV: "production",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const exited = once(child, "exit");
  try {
    const address = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Function test server did not start")),
        10000,
      );
      child.stdout.once("data", (chunk) => {
        clearTimeout(timeout);
        resolve(`http://127.0.0.1:${String(chunk).trim()}`);
      });
      void exited.then(() => {
        clearTimeout(timeout);
        reject(new Error("Function test server exited"));
      });
    });
    const request = (path: string) =>
      fetch(`${address}/api/handler?__glasscrm_route=${path}`);
    const ready = await request("ready");
    assert.equal(ready.status, 200);
    assert.deepEqual(await ready.json(), { ok: true });
    const signup = await request("public/signup");
    assert.equal(signup.status, 200);
    assert.equal((await signup.json()).signupEnabled, false);
    assert.ok(signup.headers.get("x-request-id"));
    assert.equal((await request("workspace")).status, 401);
    assert.equal((await request("ops/process-mail")).status, 401);
  } finally {
    child.kill("SIGTERM");
    await exited;
    await db.close();
  }
});
