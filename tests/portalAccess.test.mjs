import test from "node:test";
import assert from "node:assert/strict";

process.env.FRAPPE_BASE_URL = "https://backend.test";
process.env.FRAPPE_API_KEY = "key";
process.env.FRAPPE_API_SECRET = "secret";

const people = {
  "driver.sig": { user: "driver@test", roles: ["Driver"] },
  "admin.sig": { user: "admin@test", roles: ["System Manager"] },
  "unpaid.sig": { user: "unpaid@test", roles: [], subscription: { payment: { blocked: true } } },
};
let calls = [];
globalThis.fetch = async (url, options = {}) => {
  const body = options.body ? JSON.parse(options.body) : null;
  if (String(url).endsWith("validate_portal_session")) {
    const person = people[body.portal_token];
    return person ? Response.json({ message: person }) : Response.json({ exc: "no" }, { status: 401 });
  }
  calls.push({ url: String(url), body });
  if (String(url).endsWith("portal_login")) return Response.json({ message: { token: "driver.sig" } });
  if (String(url).includes("/files/")) return new Response("%PDF", { headers: { "content-type": "application/pdf" } });
  return Response.json({ message: [] });
};

async function call(name, { method = "GET", query = {}, body, headers = {} } = {}) {
  calls = [];
  const { default: handler } = await import(`../api/${name}.js`);
  const res = {
    headers: {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.code = code; return this; },
    json(value) { this.value = value; return this; },
    send(value) { this.value = value; return this; },
    end() { return this; },
  };
  await handler({ method, query, body, headers }, res);
  return res;
}
const cookie = (token) => ({ cookie: `other=1; portal_session=${token}` });
const post = (method, args, token = "driver.sig") => call("frappe", { method: "POST", query: { method }, body: { ...args, portal_token: token } });

test("files and prints need a login", async () => {
  for (const [name, query] of [["file", { path: "/private/files/a.pdf" }], ["print", { doctype: "Trip", name: "T1" }]]) {
    assert.equal((await call(name, { query })).code, 401);
    assert.equal((await call(name, { query, headers: cookie("forged.sig") })).code, 401);
    assert.equal(calls.length, 0);
    assert.equal((await call(name, { query, headers: cookie("driver.sig") })).code, 200);
  }
});

test("a file address cannot leave the files folders", async () => {
  for (const path of ["/files/../api/method/x", "/files/%2e%2e/api/method/x", "//evil.test/files/a", "/api/method/x", "/files/..\\..\\app"]) {
    assert.equal((await call("file", { query: { path }, headers: cookie("admin.sig") })).code, 400, path);
    assert.equal(calls.length, 0);
  }
  assert.equal((await call("file", { query: { path: "/files/my file.pdf" }, headers: cookie("admin.sig") })).code, 200);
});

test("a driver prints only his kinds of documents", async () => {
  const query = { doctype: "Purchase Invoice", name: "P1" };
  assert.equal((await call("print", { query, headers: cookie("driver.sig") })).code, 403);
  assert.equal((await call("print", { query, headers: cookie("admin.sig") })).code, 200);
});

test("the AI routes need a login", async () => {
  for (const name of ["ai-router", "gemini", "openai"]) {
    assert.equal((await call(name, { method: "POST", body: {} })).code, 401, name);
  }
});

test("only methods of the portal are passed on", async () => {
  for (const method of ["frappe.client.delete", "frappe.client.set_value", "frappe.desk.query_report.run", "tms.api.whatsapp_link.anything"]) {
    assert.equal((await post(method, {}, "admin.sig")).code, 403, method);
    assert.equal(calls.length, 0);
  }
});

test("a driver cannot read or write other records with the service key", async () => {
  assert.equal((await post("frappe.client.get", { doctype: "User", name: "Administrator" })).code, 403);
  assert.equal((await post("frappe.client.get_list", { doctype: "Trip" })).code, 403);
  assert.equal((await post("frappe.client.insert", { doc: JSON.stringify({ doctype: "User" }) })).code, 403);
  assert.equal((await post("frappe.client.insert", { doc: "broken" })).code, 403);
  assert.equal((await post("frappe.client.save", { doc: JSON.stringify({ doctype: "Trip", name: "T1" }) })).code, 200);
  assert.equal((await post("frappe.client.get", { doctype: "User", name: "x" }, "admin.sig")).code, 200);
});

test("the person comes from the token, in POST and in GET", async () => {
  await post("tms.api.admin_report.driver_summary", { current_user_email: "admin@test" });
  assert.equal(calls[0].body.current_user_email, "driver@test");
  assert.equal(calls[0].body.portal_token, undefined);
  await call("frappe", { query: { method: "tms.api.admin_report.driver_summary", current_user_email: ["admin@test", "x"], portal_token: "driver.sig" } });
  assert.equal(new URL(calls[0].url).searchParams.get("current_user_email"), "driver@test");
  await call("frappe", { method: "POST", query: { method: "tms.api.expense_admin.list_expenses", current_user_email: "admin@test" }, body: { portal_token: "driver.sig" } });
  assert.equal(new URL(calls[0].url).search, "");
  assert.equal(calls[0].body.current_user_email, "driver@test");
});

test("a cookie alone does not run methods; login and validation set it, logout clears it", async () => {
  const query = { method: "tms.api.driver_expense.my_expenses" };
  assert.equal((await call("frappe", { method: "POST", query, body: {}, headers: cookie("driver.sig") })).code, 401);
  for (const method of ["tms.api.auth.portal_login", "tms.api.auth.validate_portal_session"]) {
    const res = await post(method, {});
    assert.match(res.headers["set-cookie"], /^portal_session=driver\.sig; Path=\/api; .*HttpOnly; Secure; SameSite=Lax$/, method);
  }
  assert.match((await call("frappe", { method: "POST", query: { method: "portal_logout" } })).headers["set-cookie"], /Max-Age=0/);
});

test("a suspended account is stopped and may still pay", async () => {
  assert.equal((await post("tms.api.driver_expense.my_expenses", {}, "unpaid.sig")).code, 402);
  assert.equal((await post("tms.api.subscription.get_payment_status", {}, "unpaid.sig")).code, 200);
  assert.equal(calls[0].body.portal_token, "unpaid.sig");
});

test("the forgotten password works without a login, only by POST and only with its own arguments", async () => {
  const query = { method: "tms.api.portal_password.send_link" };
  const body = { mobile: "0512345678", lang: "ur", client_ip: "1.1.1.1", cmd: "x", user: "Administrator" };
  assert.equal((await call("frappe", { method: "POST", query, body, headers: { "x-forwarded-for": "9.9.9.9, 5.5.5.5" } })).code, 200);
  assert.deepEqual(calls[0].body, { mobile: "0512345678", lang: "ur", client_ip: "5.5.5.5" });
  assert.equal((await call("frappe", { query: { ...query, mobile: "0512345678" } })).code, 405);
  assert.equal(calls.length, 0);
});
