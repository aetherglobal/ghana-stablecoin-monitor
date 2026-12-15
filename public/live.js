(() => {
  "use strict";
  const el = (id) => document.getElementById(id);
  const fmt = (n, d = 2) =>
    Number.isFinite(n)
      ? n.toLocaleString("en-GH", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        })
      : "—";
  const cash = (n) => (Number.isFinite(n) ? "GH₵" + fmt(n, 4) : "—");
  const percent = (n) =>
    Number.isFinite(n) ? (n >= 0 ? "+" : "") + fmt(n, 2) + "%" : "—";
  const when = (t) =>
    t
      ? new Date(t).toLocaleString("en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Africa/Accra",
        }) + " GMT"
      : "Timestamp not supplied";
  const set = (id, value) => (el(id).textContent = value);
  const statusText = {
    current: "Current",
    retrieved: "Retrieved just now",
    stale: "Stale",
    unavailable: "Unavailable",
    "not-configured": "Not configured",
    "timestamp-unverified": "Timestamp unverified",
  };
  let latestData = null,
    busy = false,
    active = true,
    lastFetch = null;
  function tag(id, state) {
    let x = el(id);
    x.textContent = statusText[state] || "Connecting";
    x.className =
      "tag " +
      (state === "current" || state === "retrieved" ? "good" : "amber");
  }
  // Age against the server clock even when automatic polling is paused.
  let lastMonierateCheck = 0;
  function expireQuotes() {
    if (!latestData) return;
    const now =
      Date.parse(latestData.generatedAt) + Math.max(0, Date.now() - lastFetch);
    let changed = false;
    for (const source of Object.values(latestData.sources)) {
      if (
        ["current", "retrieved"].includes(source.status) &&
        Date.parse(source.expiresAt) <= now
      ) {
        source.status = "stale";
        changed = true;
      }
    }
    if (changed) render();
    else if (
      latestData.sources.monierate?.status === "current" &&
      latestData.sources.monierate.data.platforms.some((q) => {
        const expiry = Date.parse(q.expiresAt);
        return expiry <= now && expiry > lastMonierateCheck;
      })
    )
      renderMonierate();
    lastMonierateCheck = now;
  }
  function ready(source) {
    return source?.status === "current" && source.data;
  }
  function premiumVs(source, rate) {
    const mid = ready(source)?.mid;
    return Number.isFinite(mid) && mid > 0 && Number.isFinite(rate) && rate > 0
      ? percent((mid / rate - 1) * 100)
      : "—";
  }
  function renderBenchmarks() {
    const { mansa, bog } = latestData?.sources ?? {};
    const official = ready(bog)?.mid;
    set("mansaPremium", premiumVs(mansa, mansa?.data?.official));
    set("mansaBogPremium", premiumVs(mansa, official));
    set("mansaBogRate", cash(official));
  }
  function renderBook(book) {
    const chart = el("depthChart"),
      levels = el("levels");
    if (!book) {
      chart.textContent = levels.textContent =
        "No current depth. Refresh to check Quidax.";
      return;
    }
    const { bids, asks } = book;
    const rows = Array.from(
      { length: Math.max(bids.length, asks.length) },
      (_, i) =>
        "<tr>" +
        [bids[i]?.[1], bids[i]?.[0], asks[i]?.[0], asks[i]?.[1]]
          .map((n, j) => "<td>" + fmt(n, j === 1 || j === 2 ? 4 : 2) + "</td>")
          .join("") +
        "</tr>",
    );
    levels.innerHTML =
      "<table><thead><tr><th>USDT</th><th>Bid (GHS)</th><th>Ask (GHS)</th><th>USDT</th></tr></thead><tbody>" +
      rows.join("") +
      "</tbody></table>";
    if (!bids.length || !asks.length) {
      chart.textContent = "Only one side available. See Order book.";
      return;
    }
    const mid = (bids[0][0] + asks[0][0]) / 2;
    const radius = Math.max(mid - bids.at(-1)[0], asks.at(-1)[0] - mid);
    if (!radius) {
      chart.textContent = "Single price. See Order book.";
      return;
    }
    const width = Math.max(286, chart.clientWidth),
      height = 244,
      left = 48,
      right = width - 20,
      center = (left + right) / 2;
    const max = Math.max(
      ...[bids, asks].map((side) => side.reduce((n, v) => n + v[1], 0)),
    );
    const step = 10 ** Math.floor(Math.log10(max / 4));
    const limit = 4 * Math.ceil(max / (4 * step)) * step;
    const x = (p) => center + ((p - mid) * (right - left)) / (2 * radius);
    const y = (v) => height - (v / limit) * (height - 22);
    let svg =
      '<svg viewBox="0 0 ' + width + ' 278" preserveAspectRatio="none">';
    for (let i = 0; i <= 4; i++) {
      const v = (i * limit) / 4;
      svg +=
        '<path stroke="#e5e7ef" stroke-dasharray="4 4" d="M' +
        left +
        " " +
        y(v) +
        " H" +
        right +
        '"/><text x="38" y="' +
        (y(v) + 4) +
        '" text-anchor="end">' +
        fmt(v, v && v < 10 ? 2 : 0) +
        "</text>";
    }
    const ticks = width < 440 ? 4 : 8;
    for (let i = 0; i <= ticks; i++) {
      const price = mid + radius * ((2 * i) / ticks - 1);
      svg +=
        '<text x="' +
        x(price) +
        '" y="268" text-anchor="middle">' +
        fmt(price) +
        "</text>";
    }
    for (const [side, name, color] of [
      [bids, "bid", "#0ab487"],
      [asks, "ask", "#f05770"],
    ]) {
      let path = "M" + center + " " + height,
        vol = 0;
      for (const [price, size] of side) {
        vol += size;
        path += " H" + x(price) + " V" + y(vol);
      }
      svg +=
        '<linearGradient id="' +
        name +
        '" x2="0" y2="1"><stop stop-color="' +
        color +
        '" stop-opacity=".32"/><stop offset="1" stop-color="' +
        color +
        '" stop-opacity=".04"/></linearGradient>' +
        '<path fill="url(#' +
        name +
        ')" d="' +
        path +
        " V" +
        height +
        ' Z"/><path d="' +
        path +
        '" fill="none" stroke="' +
        color +
        '" stroke-width="2.3" stroke-linejoin="round"/>';
    }
    chart.innerHTML =
      svg +
      '<path d="M' +
      center +
      ' 28V244" stroke="#9081cf" stroke-dasharray="4 4"/><rect x="' +
      (center - 56) +
      '" y="6" width="112" height="28" rx="7" fill="#efedff"/><text x="' +
      center +
      '" y="24" text-anchor="middle" class="mid">Mid ' +
      fmt(mid, 4) +
      "</text></svg>";
  }
  for (const id of ["showChart", "showLevels"]) {
    el(id).onclick = () => {
      const table = id === "showLevels";
      el("depthChart").hidden = table;
      el("levels").hidden = !table;
      for (const button of [el("showChart"), el("showLevels")]) {
        button.classList.toggle("active", button === el(id));
        button.setAttribute("aria-pressed", button === el(id));
      }
    };
  }
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(() => depth()).observe(el("depthChart"));
  function clock() {
    set(
      "clock",
      new Date().toLocaleTimeString("en-GB", { timeZone: "Africa/Accra" }) +
        " GMT",
    );
  }
  clock();
  setInterval(clock, 1000);
  function depth() {
    const source = latestData?.sources?.book,
      book = source?.data;
    tag("bookStatus", source?.status);
    set(
      "depthTime",
      book
        ? "Quidax · " +
            (book.time
              ? when(book.time)
              : "Retrieved " + when(book.retrievedAt))
        : "Quidax · displayed levels only",
    );
    const usable =
      source?.status === "current" || source?.status === "retrieved";
    renderBook(usable ? book : null);
    if (!book || !usable) {
      set("bidDepth", "—");
      set("askDepth", "—");
      set(
        "depthResult",
        book
          ? "Displayed order-book observation is stale or timestamp-unverified. Refresh before estimating a fill."
          : "Order book unavailable. No depth is assumed.",
      );
      return;
    }
    const sum = (x) => x.reduce((n, v) => n + v[1], 0);
    set("bidDepth", fmt(sum(book.bids), 2));
    set("askDepth", fmt(sum(book.asks), 2));
    const amount = Number(el("depthAmount").value),
      side = el("depthSide").value;
    if (!(amount > 0 && Number.isFinite(amount))) {
      set("depthResult", "Enter a positive USDT amount.");
      return;
    }
    let remaining = amount,
      total = 0,
      filled = 0;
    for (const [price, vol] of side === "buy" ? book.asks : book.bids) {
      let take = Math.min(remaining, vol);
      total += take * price;
      filled += take;
      remaining -= take;
      if (remaining < 1e-9) break;
    }
    if (filled === 0) {
      set("depthResult", "No available levels on this side.");
      return;
    }
    const partial = remaining > 1e-9;
    el("depthResult").innerHTML =
      '<div>Visible fill <b class="' +
      (partial ? "partial" : "full") +
      '">' +
      (partial ? "Partial" : "Full") +
      " · " +
      fmt(filled) +
      " USDT</b></div>" +
      "<div>Average price <b>" +
      cash(total / filled) +
      "</b></div>" +
      "<div>Estimated " +
      (side === "sell" ? "proceeds" : "cost") +
      " <b>GH₵" +
      fmt(total) +
      "</b></div>";
  }
  function showStorage(name, feed) {
    const { available, saved } = feed?.storage ?? {};
    set("disconnect" + name, saved ? "Disconnect and forget" : "Disconnect");
    set(
      name.toLowerCase() + "Storage",
      saved
        ? "Saved in your system credential store."
        : available
          ? feed.status === "not-configured"
            ? ""
            : "Session only."
          : "Session only. Secure storage unavailable. Run npm ci, unlock your system credential store and restart.",
    );
  }
  function renderMonierate() {
    const feed = latestData?.sources?.monierate;
    const panel = el("monieratePanel");
    const local = latestData?.localMonierate === true;
    const linked = !!feed && feed.status !== "not-configured";
    panel.hidden = !local && !linked;
    el("monierateControls").hidden = !local;
    if (local) showStorage("Monierate", feed);
    el("disconnectMonierate").hidden = !linked;
    set(
      "connectMonierate",
      linked ? "Replace Monierate key" : "Connect Monierate",
    );
    el("monierateTable").hidden = !linked;
    if (!linked) {
      el("monierateRows").textContent = "";
      set(
        "monierateNote",
        "Connect Monierate to see individual platform quotes.",
      );
      return;
    }
    const now =
      Date.parse(latestData.generatedAt) + Math.max(0, Date.now() - lastFetch);
    const rows = el("monierateRows");
    rows.replaceChildren();
    const reason =
      feed.error === "upstream HTTP 400"
        ? "USDT/GHS may be unavailable."
        : ["upstream HTTP 401", "upstream HTTP 403"].includes(feed.error)
          ? "Check the Monierate key and account access."
          : feed.error;
    set(
      "monierateNote",
      (!feed.data || feed.status === "stale" ? "No current quotes. " : "") +
        (reason ? reason + " " : "") +
        "Buy and sell follow Monierate’s labels. Times are in GMT.",
    );
    for (const quote of feed.data?.platforms ?? []) {
      const row = rows.insertRow();
      const current =
        feed.status === "current" && now < Date.parse(quote.expiresAt);
      for (const value of [
        quote.code,
        quote.mode,
        cash(quote.buy),
        cash(quote.sell),
        when(quote.time),
        current ? "Current" : "Stale",
      ])
        row.insertCell().textContent = value;
    }
  }
  function render() {
    renderMonierate();
    const sources = latestData?.sources ?? {},
      q = sources.quidax,
      b = sources.bog,
      m = sources.mansa,
      t = q?.data,
      o = b?.data;
    const qReady = ready(q),
      bReady = ready(b);
    const label = el("liveStatus");
    label.className = "connection " + (qReady ? "live" : "error");
    label.innerHTML = "<i></i>";
    label.append(
      document.createTextNode(
        qReady ? "Live" : q?.status === "stale" ? "Stale" : "Unavailable",
      ),
    );
    set(
      "liveTimestamp",
      t ? "Quidax · " + when(t.time) : "No validated exchange ticker",
    );
    set("liveSell", cash(t?.sell));
    set("liveBuy", cash(t?.buy));
    set("liveMid", cash(t?.mid));
    set("liveSellNote", qReady ? "You sell USDT" : statusText[q?.status]);
    set("liveBuyNote", qReady ? "You buy USDT" : statusText[q?.status]);
    set(
      "liveSpread",
      Number.isFinite(t?.spread)
        ? "Spread " +
            fmt(t.spread) +
            (Number.isFinite(t.mid)
              ? " (" + fmt((t.spread / t.mid) * 100, 2) + "%)"
              : "")
        : "Spread unavailable",
    );
    set("liveBog", cash(o?.mid));
    set(
      "liveBogDate",
      o
        ? "USD/GHS · " + o.date + (bReady ? "" : " · " + statusText[b.status])
        : "Official reference unavailable",
    );
    set(
      "livePremium",
      qReady && bReady && Number.isFinite(t.mid) && Number.isFinite(o.mid)
        ? percent((t.mid / o.mid - 1) * 100)
        : "—",
    );
    let notes = [];
    if (!qReady) {
      notes.push(
        q?.status === "stale"
          ? "Last validated quotation shown; do not use it as a current quote."
          : "No validated live exchange rate; recorded benchmarks below remain separate.",
      );
      if (q?.error) notes.push(q.error + ".");
    }
    if (!bReady)
      notes.push("Official benchmark unavailable or stale; premium withheld.");
    if (notes.length && latestData?.generatedAt)
      notes.push("Server checked " + when(latestData.generatedAt) + ".");
    set("liveNotice", notes.join(" "));
    el("useLiveCalc").disabled = !(
      qReady &&
      (Number.isFinite(t.sell) || Number.isFinite(t.buy))
    );
    tag("quidaxSourceStatus", q?.status);
    tag("bogSourceStatus", b?.status);
    depth();
    renderBenchmarks();
    tag("mansaStatus", m?.status);
    tag("mansaSourceStatus", m?.status);
    tag("monierateSourceStatus", sources.monierate?.status ?? "not-configured");
    set("mansaMid", cash(m?.data?.mid));
    const local = latestData.localMansa === true;
    const linked = m?.status !== "not-configured";
    el("mansaControls").hidden = !local;
    if (local) showStorage("Mansa", m);
    el("disconnectMansa").hidden = !linked;
    set("connectMansa", linked ? "Replace Mansa key" : "Connect Mansa");
    set(
      "mansaDetail",
      local && !linked
        ? "Connect your Mansa account to see the composite and premiums."
        : m?.data
          ? "Observation " +
            when(m.data.time) +
            " · " +
            statusText[m.status] +
            " · " +
            fmt(m.data.offers, 0) +
            " sampled offers · " +
            (Number.isFinite(m.data.depth)
              ? "US$" + fmt(m.data.depth, 0)
              : "unreported") +
            " sampled depth. Source: Mansa Markets."
          : m?.status === "not-configured"
            ? "Enable the licensed Mansa data API via server-side configuration (MANSA_ENABLED and MANSA_API_KEY)."
            : "Composite feed unavailable; no synthetic benchmark is generated.",
    );
    const budget = m?.budget;
    el("mansaBudget").hidden = !budget;
    if (budget) {
      const count =
        budget.used === null
          ? "Counter unavailable. Requests paused."
          : budget.used +
            " / " +
            budget.limit +
            " Mansa attempts · " +
            budget.day +
            " UTC" +
            (budget.used >= budget.limit
              ? " · Further calls paused until midnight UTC"
              : " · Hourly refresh");
      set("mansaBudget", count);
    }
    el("recordMansa").disabled = !ready(m);
  }
  let refreshQueued = false,
    localToken = "";
  function localFailure(status) {
    if (status === 401)
      return "Local sign-in expired. Reload the dashboard and sign in again.";
    if (status === 403)
      return "Local access denied. Open the address printed by npm start directly and reload.";
    if (status === 404 || status === 405)
      return "Key entry is unavailable. Restart with npm start without startup keys and reload this tab.";
    if (status === 409)
      return "A key check is already running. Wait a moment and refresh.";
    return (
      "Local server returned HTTP " +
      status +
      ". Restart with npm start and reload the dashboard."
    );
  }
  async function refresh() {
    if (busy) {
      refreshQueued = true;
      return;
    }
    busy = true;
    el("refreshLive").disabled = true;
    try {
      const r = await fetch("/api/market", {
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw Error("HTTP " + r.status);
      const d = await r.json();
      if (d.schemaVersion !== 2 || !d.sources) throw Error("Invalid response");
      localToken = r.headers?.get?.("X-Monitor-Token") || "";
      latestData = d;
      lastFetch = Date.now();
      render();
    } catch (e) {
      if (latestData) {
        for (const v of Object.values(latestData.sources)) {
          if (v.data) v.status = "stale";
          else if (v.status !== "not-configured") v.status = "unavailable";
        }
        render();
      } else {
        set("liveStatus", "Feed unavailable");
        el("liveStatus").className = "connection error";
        set("liveTimestamp", "Could not connect to the data service.");
        set(
          "liveNotice",
          "No valid response received. Use the recorded market intelligence section only as historical context.",
        );
      }
    } finally {
      busy = false;
      el("refreshLive").disabled = false;
      if (refreshQueued) {
        refreshQueued = false;
        refresh();
      }
    }
  }
  function bindKeyDialog(name) {
    const provider = name.toLowerCase();
    const keyDialog = el(provider + "Dialog");
    let changing = false;
    el("connect" + name).onclick = () => {
      set(provider + "Title", el("connect" + name).textContent);
      set(provider + "Error", "");
      set(provider + "Message", "");
      el(provider + "Key").value = "";
      const storage = latestData.sources[provider]?.storage;
      const remember = el(provider + "Remember");
      remember.disabled = !storage?.available;
      remember.checked = !!storage?.available;
      set(
        provider + "Hint",
        !storage?.available
          ? "Secure storage unavailable. This connection lasts until the server stops."
          : storage.saved
            ? "Uncheck to remove the saved key and keep the replacement for this session only."
            : "Save in your system credential store and reconnect after restarts. Only use on a trusted, single-user computer.",
      );
      keyDialog.showModal();
    };
    keyDialog.oncancel = (event) => {
      if (changing) event.preventDefault();
    };
    keyDialog.onclose = () => {
      el(provider + "Key").value = "";
    };
    el("cancel" + name).onclick = () => keyDialog.close();
    async function changeConnection(action) {
      if (changing || !latestData?.["local" + name]) return;
      const connect = action === "connect";
      const input = el(provider + "Key");
      const body = JSON.stringify(
        connect
          ? {
              action,
              key: input.value.trim(),
              remember: el(provider + "Remember").checked,
            }
          : { action },
      );
      input.value = "";
      changing = true;
      const controls = [
        "save" + name,
        "cancel" + name,
        "connect" + name,
        "disconnect" + name,
        provider + "Key",
      ];
      for (const id of controls) el(id).disabled = true;
      set("save" + name, connect ? "Checking…" : "Check and connect");
      set(provider + "Error", "");
      set(provider + "Message", "");
      try {
        const r = await fetch("/api/local/" + provider, {
          method: "POST",
          mode: "same-origin",
          referrerPolicy: "same-origin",
          redirect: "error",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "X-Monitor-Action": provider,
            "X-Monitor-Token": localToken,
          },
          body,
          signal: AbortSignal.timeout(60000),
        });
        const result = await r.json().catch(() => ({}));
        if (!r.ok) {
          if (result.budget && latestData?.sources?.[provider]) {
            latestData.sources[provider].budget = result.budget;
            render();
          }
          set(
            connect ? provider + "Error" : provider + "Message",
            result.message || localFailure(r.status),
          );
          return;
        }
        if (result.status !== 200) throw Error("Unexpected local response");
        if (connect) keyDialog.close();
        set(
          provider + "Message",
          name +
            (connect ? " connected to this local server." : " disconnected."),
        );
        latestData.sources[provider] = { status: "not-configured", data: null };
        render();
        await refresh();
      } catch {
        set(
          keyDialog.open ? provider + "Error" : provider + "Message",
          "Could not confirm the change. Refresh to check the connection.",
        );
      } finally {
        changing = false;
        for (const id of controls) el(id).disabled = false;
        set("save" + name, "Check and connect");
        if (keyDialog.open) input.focus();
      }
    }
    el(provider + "Form").onsubmit = (event) => {
      event.preventDefault();
      changeConnection("connect");
    };
    el("disconnect" + name).onclick = () => changeConnection("disconnect");
  }
  bindKeyDialog("Mansa");
  bindKeyDialog("Monierate");
  el("refreshLive").onclick = refresh;
  el("depthSide").onchange = depth;
  el("depthAmount").oninput = depth;
  el("useLiveCalc").onclick = () => {
    const t = latestData?.sources?.quidax?.data,
      b = latestData?.sources?.bog?.data;
    expireQuotes();
    if (!ready(latestData?.sources?.quidax)) return;
    const side = el("depthSide").value,
      rate = t[side];
    if (!Number.isFinite(rate)) {
      toast("No live quote for that side.");
      return;
    }
    el("calcSide").value = side;
    el("calcAmount").value = el("depthAmount").value;
    el("calcRate").value = rate;
    el("calcOfficial").value = ready(latestData.sources.bog) ? b.mid : "";
    go("pricing");
    calculate();
  };
  // Existing manual capture is explicitly separate from live venue observations.
  el("recordMansa").onclick = () => {
    expireQuotes();
    const x = latestData?.sources?.mansa?.data;
    if (!x || !ready(latestData.sources.mansa)) return;
    if (state.history.some((r) => r.time === x.time && r.source === x.source)) {
      toast("This observation is already recorded.");
      return;
    }
    state.history.push({
      time: x.time,
      buy: x.buy,
      sell: x.sell,
      mid: x.mid,
      official: x.official,
      offers: x.offers,
      depth: x.depth,
      venues: null,
      source: x.source,
      url: x.url,
    });
    save();
  };
  el("autoRefresh").onchange = () => {
    active = el("autoRefresh").checked;
    if (active) refresh();
  };
  document.addEventListener("visibilitychange", () => {
    expireQuotes();
    if (!document.hidden && active) refresh();
  });
  setInterval(expireQuotes, 1000);
  setInterval(() => {
    if (active && !document.hidden) refresh();
  }, 60000);
  refresh();
})();
