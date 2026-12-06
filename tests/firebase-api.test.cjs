const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/api.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});

function setup(respond) {
  const tokens = [];
  const requests = [];
  const auth = { currentUser: { uid: "owner", async getIdToken(force) {
    tokens.push(force);
    return force ? "new" : "current";
  } } };
  const context = { exports: {}, process: { env: {} }, require: () => ({ clientAuth: () => auth }),
    fetch: async (url, options) => {
      requests.push(options);
      return respond(requests.length, auth);
    },
  };
  vm.runInNewContext(outputText, context);
  return { api: context.exports.api, tokens, requests };
}

test("a 401 refreshes once and replays the same calendar write", async () => {
  const { api, tokens, requests } = setup(n => Response.json({}, { status: n === 1 ? 401 : 200 }));
  await api("/me/calendar/v3", { uid: "owner", method: "PUT", body: { version: 3, revision: 7 } });
  assert.deepEqual(tokens, [undefined, true]);
  assert.deepEqual(requests.map(r => r.headers.Authorization), ["Bearer current", "Bearer new"]);
  assert.equal(requests[1].body, requests[0].body);
  assert.equal(requests[1].method, "PUT");
});

test("a second 401 or a verification rejection returns to the caller", async () => {
  for (const status of [401, 403]) {
    const { api, requests } = setup(() => Response.json({ detail: "Denied" }, { status }));
    await assert.rejects(api("/me", { uid: "owner" }), e => e.status === status);
    assert.equal(requests.length, status === 401 ? 2 : 1);
  }
});

test("switching accounts blocks queued writes and retries", async () => {
  const { api, requests } = setup((n, auth) => {
    auth.currentUser = { uid: "another-user" };
    return Response.json({}, { status: 401 });
  });
  await assert.rejects(api("/me/calendar/v3", { uid: "owner", method: "PUT" }), /Account changed/);
  await assert.rejects(api("/me/calendar/v3", { uid: "owner", method: "PUT" }), /Sign in again/);
  assert.equal(requests.length, 1);
});
