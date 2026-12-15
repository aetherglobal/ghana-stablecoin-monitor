import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("depth chart, order book and simulator share one quote and expire together", async () => {
  const html = readFileSync("public/index.html", "utf8");
  const elements = Object.fromEntries(
    [...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [
      id,
      {
        append() {},
        classList: { toggle() {} },
        setAttribute() {},
        clientWidth: 420,
      },
    ]),
  );
  const { depthAmount, depthSide, depthResult, depthChart, levels } = elements;
  depthAmount.value = "5";
  depthSide.value = "sell";
  const book = {
    status: "current",
    data: {
      bids: [
        [12, 2],
        [11, 2],
      ],
      asks: [
        [13, 3],
        [14, 4],
      ],
    },
  };
  const sources = {
    book,
    quidax: { status: "unavailable" },
    bog: { status: "unavailable" },
    mansa: { status: "not-configured" },
  };
  let requests = 0;
  runInNewContext(readFileSync("public/live.js", "utf8"), {
    document: {
      getElementById: (id) => elements[id],
      addEventListener() {},
      createTextNode: (t) => t,
    },
    setInterval() {},
    AbortSignal,
    fetch: async () => {
      requests++;
      return { ok: true, json: async () => ({ schemaVersion: 2, sources }) };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(depthChart.innerHTML, /Mid 12.5000/);
  assert.match(depthResult.innerHTML, /Partial · 4.00 USDT/);
  assert.match(depthResult.innerHTML, /GH₵46.00/);
  elements.showLevels.onclick();
  assert.equal(levels.hidden, false);
  assert.match(levels.innerHTML, /13.0000/);
  depthSide.value = "buy";
  depthSide.onchange();
  assert.match(depthResult.innerHTML, /Full · 5.00 USDT/);
  assert.match(depthResult.innerHTML, /GH₵67.00/);
  assert.equal(requests, 1);
  book.status = "stale";
  await elements.refreshLive.onclick();
  assert.match(levels.textContent, /No current depth/);
  assert.match(depthChart.textContent, /No current depth/);
  assert.match(depthResult.textContent, /stale/);
});
