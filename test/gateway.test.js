import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocketServer } from "ws";
import Gateway, { backoff } from "../dist/bro/gateway.js";

let server;
let gateway;
/** Every message the fake server got, by connection. */
let received;
/** What the fake server does with a new connection. */
let answer;

const ready = JSON.stringify({ t: "ready", d: { hello: true } });

beforeEach(async () => {
  received = [];
  answer = (ws) => ws.send(ready);
  server = new WebSocketServer({ port: 0, path: "/api/ws" });
  server.on("connection", (ws) => {
    const messages = [];
    received.push(messages);
    ws.on("message", (raw) => {
      messages.push(raw.toString());
      if (messages.length === 1) answer(ws, received.length);
      else if (raw.toString() === "ping" && !server.silent) ws.send("pong");
    });
  });
  await once(server, "listening");
});

afterEach(() => {
  gateway?.disconnect();
  for (const ws of server.clients) ws.terminate();
  server.close();
});

function connect(options = {}) {
  gateway = new Gateway({
    url: `http://localhost:${server.address().port}/`,
    token: "secret",
    minDelay: 10,
    maxDelay: 40,
    ...options,
  });
  gateway.connect();
  return gateway;
}

test("identifies first", async () => {
  const [data] = await once(connect(), "ready");
  assert.deepEqual(data, { hello: true });
  assert.deepEqual(JSON.parse(received[0][0]), { op: "identify", token: "secret" });
});

test("sends pings, and measures how long they take", async () => {
  const events = [];
  connect({ pingInterval: 20 }).on("event", (t) => events.push(t));
  await sleep(100);
  assert.ok(received[0].filter((m) => m === "ping").length >= 2);
  assert.ok(gateway.latency >= 0);
  assert.equal(received.length, 1);
  assert.deepEqual(events, ["ready"]);
});

test("reconnects when the connection closes", async () => {
  await once(connect(), "ready");
  const again = once(gateway, "ready");
  for (const ws of server.clients) ws.close();
  await once(gateway, "reconnecting");
  assert.equal(gateway.readyAt, undefined);
  await again;
  assert.equal(received.length, 2);
  assert.equal(JSON.parse(received[1][0]).op, "identify");
});

test("reconnects when no pong arrives", async () => {
  server.silent = true;
  await once(connect({ pingInterval: 20, pongTimeout: 20 }), "ready");
  await once(gateway, "ready");
  assert.equal(received.length, 2);
});

test("reconnects when ready never arrives", async () => {
  answer = (ws, count) => count > 1 && ws.send(ready);
  await once(connect({ readyTimeout: 30 }), "ready");
  assert.equal(received.length, 2);
});

test("waits longer each time, and starts over once it works", async () => {
  answer = (ws, count) => (count === 5 ? ws.send(ready) : ws.close());
  const delays = [];
  connect().on("reconnecting", (delay) => delays.push(delay));
  await once(gateway, "ready");
  assert.deepEqual(delays, [10, 20, 40, 40]);
  for (const ws of server.clients) ws.close();
  await once(gateway, "reconnecting");
  assert.equal(delays[4], 10);
});

test("keeps trying when nothing answers", async () => {
  const url = `http://localhost:${server.address().port}`;
  server.close();
  await once(server, "close");
  gateway = new Gateway({ url, token: "secret", minDelay: 5, maxDelay: 5 });
  gateway.connect();
  await once(gateway, "reconnecting");
  await once(gateway, "reconnecting");
});

test("stops after auth_failed", async () => {
  answer = (ws) => {
    ws.send(JSON.stringify({ t: "auth_failed", d: {} }));
    ws.close();
  };
  let reconnects = 0;
  connect().on("reconnecting", () => reconnects++);
  await once(gateway, "auth_failed");
  await sleep(100);
  assert.equal(received.length, 1);
  assert.equal(reconnects, 0);
});

test("doesn't reconnect after being told to stop", async () => {
  await once(connect(), "ready");
  gateway.disconnect();
  await sleep(60);
  assert.equal(received.length, 1);
});

test("ignores things it can't read", async () => {
  answer = (ws) => {
    for (const junk of ["not json", "null", "[]", '{"t":5}']) ws.send(junk);
    ws.send(ready);
  };
  await once(connect(), "ready");
});

test("backoff has a limit", () => {
  assert.deepEqual(
    [0, 1, 2, 10].map((n) => backoff(n, 3000, 60_000)),
    [3000, 6000, 12_000, 60_000],
  );
});
