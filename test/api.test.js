import assert from "node:assert/strict";
import { test } from "node:test";
import { AxiosError } from "axios";
import BroApi, { BroError, MAX_UPLOAD_BYTES } from "../dist/bro/api.js";
import SendQueue from "../dist/bro/sendQueue.js";

/** Answers each request with the next one of `replies`. */
function fake(...replies) {
  const requests = [];
  const adapter = async (config) => {
    requests.push(config);
    const reply = replies.shift();
    if (reply.code) throw new AxiosError("failed", reply.code, config);
    const response = { status: reply.status ?? 200, data: reply.data, headers: {}, config, statusText: "" };
    if (response.status >= 400) throw new AxiosError("failed", "ERR", config, null, response);
    return response;
  };
  return { requests, api: new BroApi({ url: "https://bro.test/", token: "secret", rateLimitWait: 1, adapter }) };
}

test("sends the token to the right address", async () => {
  const { api, requests } = fake({ data: { id: 1 } });
  await api.createMessage("chan", { content: "hi" });
  const [request] = requests;
  assert.equal(request.baseURL + request.url, "https://bro.test/api/channels/chan/messages");
  assert.equal(request.headers.Authorization, "Bot secret");
  assert.equal(request.timeout, 30_000);
  assert.ok(request.maxBodyLength >= MAX_UPLOAD_BYTES);
});

test("turns errors into readable ones without the token", async () => {
  const { api } = fake({ status: 403, data: { error: "You can't do that" } });
  await assert.rejects(api.createMessage("chan", { content: "hi" }), (e) => {
    assert.ok(e instanceof BroError);
    assert.equal(e.message, "You can't do that");
    assert.equal(e.status, 403);
    assert.ok(!JSON.stringify(e, Object.getOwnPropertyNames(e)).includes("secret"));
    return true;
  });
});

test("tries again after a 429, but not forever", async () => {
  const limited = { status: 429, data: { error: "Slow down" } };
  const once = fake(limited, { data: { id: 5 } });
  assert.equal((await once.api.createMessage("chan", { content: "hi" })).id, 5);
  const forever = fake(limited, limited, limited, limited);
  await assert.rejects(forever.api.createMessage("chan", { content: "hi" }), { status: 429 });
  assert.equal(forever.requests.length, 3);
});

test("never sends a message twice after a timeout", async () => {
  const { api, requests } = fake({ code: "ECONNABORTED" }, { data: { id: 5 } });
  await assert.rejects(api.createMessage("chan", { content: "hi" }), /too long/);
  assert.equal(requests.length, 1);
});

test("finds one message in the ones around it", async () => {
  const page = { data: { messages: [{ id: 4 }, { id: 5 }, { id: 6 }] } };
  const { api, requests } = fake(page, page);
  assert.equal((await api.getMessage("chan", 5)).id, 5);
  assert.deepEqual(requests[0].params, { around: 5 });
  await assert.rejects(api.getMessage("chan", 9), { status: 404 });
});

test("uploads the bytes as they are", async () => {
  const { api, requests } = fake({ data: { id: "file" } });
  await api.upload("a b.png", "image/png", Buffer.from("hello"));
  assert.deepEqual(requests[0].params, { name: "a b.png", type: "image/png" });
  assert.equal(Buffer.from(requests[0].data).toString(), "hello");
  assert.equal(requests[0].headers["Content-Type"], "image/png");
});

test("holds back messages over the limit, and keeps their order", async () => {
  const queue = new SendQueue(2, 60);
  const start = Date.now();
  const times = [];
  await Promise.all([1, 2, 3].map((n) => queue.add(async () => times.push([n, Date.now() - start]))));
  assert.deepEqual(
    times.map(([n]) => n),
    [1, 2, 3],
  );
  assert.ok(times[1][1] < 50);
  assert.ok(times[2][1] >= 55);
});

test("carries on after a message fails", async () => {
  const queue = new SendQueue(5, 1000);
  await assert.rejects(queue.add(() => Promise.reject(new Error("no"))));
  assert.equal(await queue.add(async () => "yes"), "yes");
});
