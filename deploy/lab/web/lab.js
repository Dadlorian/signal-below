// Bug Lab v1: a staging-only overlay. nginx injects it into the TEST copy (see run-lab.sh); it is never in the live image.
// It does not edit the game's code. It looks at the page, draws red boxes, sends the same key/mouse events a player would,
// reads and sets the live run through the page, and edits the TEST save in localStorage.
(() => {
  if (window.__labLoaded) return;
  window.__labLoaded = true;
  const VERSION = "1";
  const BUILD = window.__LAB_BUILD || "?";
  const SAVE_KEY = "jb-playnet-deep-signal-profile-v5";
  const FB_KEY = "signal-below-lab-v1-feedback";
  const ENEMY_IDS = ["dummy", "stalker", "brute", "archer", "phaser", "flyer", "bandit", "burrower", "mimic", "demodrone", "boss"];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();

  // ---------- feedback storage ----------
  let fb = { verdict: {}, note: {}, result: {}, check: {}, marks: [], sel: 0, wide: false, filter: "all" };
  try { fb = Object.assign(fb, JSON.parse(localStorage.getItem(FB_KEY) || "{}")); } catch (e) { /* keep in memory */ }
  const saveFb = () => { try { localStorage.setItem(FB_KEY, JSON.stringify(fb)); } catch (e) { /* ignore */ } };

  // ---------- find things on the page ----------
  function findByText(re) {
    let best = null;
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("#bug-lab-host") || el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "svg" || el.closest("svg")) continue;
      if (!re.test(norm(el.textContent))) continue;
      if ([...el.children].some((c) => re.test(norm(c.textContent)))) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) best = best || el;
    }
    return best;
  }
  const armoryOpen = () => !!findByText(/GEAR & VAULT/);
  const key = (type, code, extra = {}) => window.dispatchEvent(new KeyboardEvent(type, Object.assign({ code, key: code.replace("Key", "").toLowerCase(), bubbles: true, cancelable: true }, extra)));
  const clickText = (re) => { const e = findByText(re); if (e) { (e.closest("button") || e).click(); return true; } return false; };

  // ---------- red boxes ----------
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("style", "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000");
  document.body.appendChild(svg);
  const pins = new Map();
  function box(r, label, color, dashed) {
    const g = document.createElementNS(NS, "g"), rect = document.createElementNS(NS, "rect"), pad = 4;
    rect.setAttribute("x", r.left - pad); rect.setAttribute("y", r.top - pad);
    rect.setAttribute("width", r.width + pad * 2); rect.setAttribute("height", r.height + pad * 2);
    rect.setAttribute("fill", color + "22"); rect.setAttribute("stroke", color); rect.setAttribute("stroke-width", "3"); rect.setAttribute("rx", "6");
    if (dashed) rect.setAttribute("stroke-dasharray", "8 5");
    g.appendChild(rect);
    if (label) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", Math.max(6, r.left)); t.setAttribute("y", r.top > 30 ? r.top - 10 : r.bottom + 22);
      t.setAttribute("fill", "#fff"); t.setAttribute("stroke", color); t.setAttribute("stroke-width", "4"); t.setAttribute("paint-order", "stroke");
      t.setAttribute("style", "font:700 16px system-ui"); t.textContent = label; g.appendChild(t);
    }
    svg.appendChild(g);
  }
  function draw() {
    svg.replaceChildren();
    for (const p of pins.values()) {
      const t = p.get(); if (!t) continue;
      const r = t.getBoundingClientRect ? t.getBoundingClientRect() : t;
      if (r.width > 0 && r.height > 0) box(r, p.label, p.color || "#ff3b3b", false);
    }
    fb.marks.forEach((m, i) => box({ left: m.x, top: m.y, width: m.w, height: m.h, bottom: m.y + m.h }, "#" + (i + 1) + " " + (m.note || ""), "#3b9bff", true));
  }
  setInterval(draw, 250);
  window.addEventListener("resize", draw);

  // ---------- play box: read and change the live run ----------
  let runHook = null;
  function findRunHook() {
    const rootEl = document.getElementById("root"); if (!rootEl) return null;
    const k = Object.keys(rootEl).find((x) => x.startsWith("__reactContainer$")); if (!k) return null;
    let hit = null;
    (function walk(f) {
      while (f && !hit) {
        let h = f.memoizedState, n = 0;
        while (h && typeof h === "object" && n < 80) {
          const s = h.memoizedState;
          if (s && typeof s === "object" && s.player && s.currentRoom && "enemies" in s && h.queue && h.queue.dispatch) { hit = h; break; }
          h = h.next; n++;
        }
        if (hit) break;
        if (f.child) walk(f.child);
        f = f.sibling;
      }
    })(rootEl[k].stateNode.current);
    return hit;
  }
  const getRun = () => { runHook = findRunHook() || runHook; return runHook ? runHook.memoizedState : null; };
  const setRun = (fn) => { const h = findRunHook(); if (!h) throw new Error("The game is not ready yet."); h.queue.dispatch((prev) => fn(prev)); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(120); } return null; };

  // ---------- test-save tools ----------
  const backupOnce = () => { try { if (!localStorage.getItem("lab-save-backup") && localStorage.getItem(SAVE_KEY)) localStorage.setItem("lab-save-backup", localStorage.getItem(SAVE_KEY)); } catch (e) { /* ignore */ } };
  function patchSave(fn) {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) throw new Error("No test save yet. Press PLAY once, then try again.");
    backupOnce(); const p = JSON.parse(raw); fn(p); localStorage.setItem(SAVE_KEY, JSON.stringify(p));
  }
  const SLOTS = ["weapon", "helmet", "chestplate", "pants", "shoes", "necklace", "ring"];
  const RARS = ["Common", "Uncommon", "Rare", "Epic", "Legendary"];
  // Only floors 1..n are unlocked, like a real save that has reached floor n.
  const unlockUpTo = (n) => (p) => { p.unlockedSignalLinks = Array.from({ length: n }, (_, i) => i + 1); p.introWatched = true; };
  const unlockEnemies = (p) => { p.enemyRecords = p.enemyRecords || {}; for (const id of ENEMY_IDS) { const r = p.enemyRecords[id] || { kills: 0, deathsTo: 0, goldDropped: 0, gemsDropped: 0 }; if (!r.kills) r.kills = 1; p.enemyRecords[id] = r; } };
  const fillVault = (p) => {
    p.bankedGear = Array.from({ length: 256 }, (_, i) => {
      const slot = SLOTS[i % 7], rarity = RARS[Math.floor(i / 7) % 5], rank = Math.floor(i / 35);
      const it = { id: "lab-" + i, baseKey: slot + ":" + rarity + ":lab item", name: "Lab Item " + i, rarity, slot, count: 1, power: 5, attackBonus: 1, healthBonus: 1, guardBonus: 0, agilityBonus: 0, ascensionRank: rank };
      if (slot === "weapon") it.weaponType = "Rapier";
      return it;
    });
  };

  // ---------- trips: steps that survive a page reload ----------
  const PEND = "signal-below-lab-pending";
  const later = (steps) => { try { sessionStorage.setItem(PEND, JSON.stringify(steps)); } catch (e) { /* ignore */ } location.reload(); };
  const openArmory = async () => { if (!armoryOpen()) { key("keydown", "KeyI"); key("keyup", "KeyI"); await waitFor(armoryOpen, 2000); } };
  const clickFirst = async (re, ms) => { const e = await waitFor(() => findByText(re), ms || 4000); if (!e) throw new Error("Could not find " + re); (e.closest("button") || e).click(); await sleep(250); };
  async function runStep(s) {
    const i = s.indexOf(":"), name = i < 0 ? s : s.slice(0, i), arg = i < 0 ? "" : s.slice(i + 1);
    if (name === "title") await waitFor(() => findByText(/PLAY \(FLOOR/i));
    else if (name === "floor") {
      // With only floor 1 unlocked the title screen has no floor buttons: PLAY starts floor 1 directly.
      const fb1 = await waitFor(() => findByText(new RegExp("^F" + String(arg).padStart(2, "0") + "$")), String(arg) === "1" ? 1500 : 5000);
      if (fb1) { (fb1.closest("button") || fb1).click(); await sleep(250); } else if (String(arg) !== "1") throw new Error("Could not find the floor button F" + arg);
      await clickFirst(/PLAY \(FLOOR/i);
      await waitFor(() => { const r = getRun(); return r && r.status === "playing"; }, 12000);
    }
    else if (name === "armory") await openArmory();
    else if (name === "tab") await clickFirst(new RegExp(arg, "i"));
    // God mode keeps the hero's health full. It does NOT use the game's invulnerable state, which makes the hero blink.
    else if (name === "god") { clearInterval(window.__labGod); window.__labGod = setInterval(() => { try { setRun((p) => (p.status === "playing" && p.player.health < p.player.maxHealth ? { ...p, player: { ...p.player, health: p.player.maxHealth } } : p)); } catch (e) { /* game not ready */ } }, 250); }
    else if (name === "nogod") { clearInterval(window.__labGod); window.__labGod = 0; }
    else if (name === "gold") setRun((p) => ({ ...p, carriedGold: +arg }));
    else if (name === "clear") setRun((p) => ({ ...p, enemies: [] }));
    else if (name === "lift") setRun((p) => ({ ...p, player: { ...p.player, x: 960 } }));
    else if (name === "heal") setRun((p) => ({ ...p, player: { ...p.player, health: p.player.maxHealth, stamina: p.player.maxStamina } }));
    else if (name === "kind") setRun((p) => ({ ...p, enemies: p.enemies.map((e) => (e.kind === "boss" || e.kind === "dummy" ? e : { ...e, kind: arg, z: arg === "flyer" ? 36 : 0, health: e.maxHealth })) }));
    else if (name === "pin") { const b = BUGS.find((x) => x.id === arg); if (b && b.pin) pins.set(b.id, { get: b.pin.get, label: b.pin.label }); }
    else if (name === "wait") await sleep(+arg);
    else if (name === "checks") await runChecks();
    else if (name === "sellcheck") {
      const stacks = () => { const e = findByText(/VAULT STACKS: \d+/); const m = e && /VAULT STACKS: (\d+)/.exec(norm(e.textContent)); return m ? +m[1] : -1; };
      const sellBtn = () => findByText(/^(SELL ALL|TAP AGAIN TO SELL)$/);
      await waitFor(() => stacks() > 0, 4000);
      const n0 = stacks(); let b = sellBtn(); if (!b) throw new Error("could not find the SELL ALL button");
      (b.closest("button") || b).click(); await sleep(500);
      const n1 = stacks(); const label = norm((sellBtn() || {}).textContent || "(button gone)");
      b = sellBtn(); if (b) { (b.closest("button") || b).click(); await sleep(600); }
      const n2 = stacks();
      const asked = n1 === n0 && /TAP AGAIN/.test(label), sold = n2 < n1;
      fb.check.sell = Object.assign(fb.check.sell || {}, { [BUILD]: { pass: asked && sold, detail: "first tap: " + n0 + " stacks -> " + n1 + " (should stay the same); the button then said \"" + label + "\". Second tap: " + n1 + " -> " + n2 + " (should sell)" } }); saveFb();
      announce((asked && sold ? "PASSED: " : "FAILED: ") + "SELL check. First tap " + n0 + " -> " + n1 + " stacks; button said \"" + label + "\". Second tap -> " + n2 + ". Your test save is put back in 4 seconds (the page reloads).", 6000);
      try { const orig = localStorage.getItem("lab-save-backup"); if (orig) localStorage.setItem(SAVE_KEY, orig); } catch (e) { /* ignore */ }
      await sleep(4000); location.reload();
    }
    else if (name === "continue") { const c = findByText(/CONTINUE TO EXTRACTION LIFT/); if (c) { (c.closest("button") || c).click(); await sleep(400); setRun((p) => ({ ...p, player: { ...p.player, x: 960 } })); } }
    else if (name === "xpgive") setRun((p) => ({ ...p, player: { ...p.player, xp: Math.max(1, Math.min(77, p.player.xpToNext - 1)) } }));
    else if (name === "victorycheck" || name === "xpcheck" || name === "deploycheck") {
      const saved = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "{}"); } catch (e) { return {}; } };
      let id, pass, detail;
      if (name === "victorycheck") {
        const g0 = saved().gold || 0; await clickFirst(/DEPLOY AGAIN/); await sleep(2500); const g1 = saved().gold || 0;
        id = "victory"; pass = g1 - g0 === 800; detail = "saved gold before DEPLOY AGAIN: " + g0 + ", after: " + g1 + " (it should go up by 800)";
      } else if (name === "xpcheck") {
        const r = getRun(), want = r ? r.player.xp : -1, x0 = saved().xp; await clickFirst(/EXTRACT & OPEN ARMORY/); await sleep(800); const x1 = saved().xp;
        id = "xp"; pass = x1 === want && want > 0; detail = "the hero had " + want + " XP in the run; saved XP before extracting: " + x0 + ", after: " + x1 + " (it should equal " + want + ")";
      } else {
        const onMap = !!findByText(/S1: OUTER BUNKER|SECTOR 0/i);
        const btn = findByText(/^▶ DEPLOY F\d+$/), msgOn = !!findByText(/Finish or extract the run first/);
        id = "deploymid"; pass = onMap && !btn && msgOn;
        detail = !onMap ? "could not reach the Field Book map page, so this could not be tested" : "with 500 gold in the pack, on the map page the DEPLOY button is " + (btn ? "SHOWING (pressing it would lose the 500)" : "hidden") + ", and the extract-first message is " + (msgOn ? "shown" : "not shown");
      }
      fb.check[id] = Object.assign(fb.check[id] || {}, { [BUILD]: { pass: !!pass, detail } }); saveFb();
      announce((pass ? "PASSED: " : "FAILED: ") + detail, 8000);
    }
    else if (name === "corruptverify") {
      const BROKEN_RAW = '{"version":5,"level":';
      const note = !!(await waitFor(() => findByText(/COULD NOT BE READ/), 3000));
      let kept = false; try { kept = localStorage.getItem(SAVE_KEY + "-broken-backup") === BROKEN_RAW; } catch (e) { /* ignore */ }
      fb.check.corrupt = Object.assign(fb.check.corrupt || {}, { [BUILD]: { pass: kept && note, detail: "a copy of the broken save was kept: " + (kept ? "yes" : "no") + ". A warning is on screen: " + (note ? "yes" : "no") } }); saveFb();
      announce((kept && note ? "PASSED: " : "FAILED: ") + "broken-save check. Copy kept: " + (kept ? "yes" : "no") + ". Warning shown: " + (note ? "yes" : "no") + ". Putting your test save back; the page reloads in 3 seconds.", 5000);
      try { const orig = sessionStorage.getItem("lab-corrupt-orig"); if (orig) localStorage.setItem(SAVE_KEY, orig); localStorage.removeItem(SAVE_KEY + "-broken-backup"); } catch (e) { /* ignore */ }
      await sleep(3000); location.reload();
    }
  }
  let tripLabel = "the next stop";
  let toastMsg = "";
  const toast = (m) => { toastMsg = m; render(); setTimeout(() => { if (toastMsg === m) { toastMsg = ""; render(); } }, 7000); };
  async function trip(steps, reloadFirst, prep) {
    try {
      pins.clear();
      if (prep) prep();
      if (reloadFirst) { announce("Going to: " + tripLabel + ". The page reloads in 2 seconds so the trip starts clean.", 4000); await sleep(2000); return later(["title"].concat(steps)); }
      for (const s of steps) await runStep(s);
    } catch (e) { toast("Could not do that: " + e.message); }
    render();
  }
  async function resumePending() {
    let steps = null;
    try { steps = JSON.parse(sessionStorage.getItem(PEND) || "null"); sessionStorage.removeItem(PEND); } catch (e) { /* ignore */ }
    if (!steps) return;
    announce("Page reloaded. Continuing the trip...", 3000);
    await sleep(600);
    try { for (const s of steps) await runStep(s); } catch (e) { toast("Could not finish the trip: " + e.message); }
    render();
  }
  const goFloor = (n, extra, prep) => trip(["floor:" + n].concat(extra || []), true, () => { patchSave(unlockUpTo(n)); if (prep) prep(); });
  // An older single result ("fixed: ...") becomes { fixed: "..." } so before and after can sit side by side.
  const asObj = (cur) => { if (!cur) return {}; if (typeof cur === "object") return cur; const m = /^(before|fixed): ([\s\S]*)$/.exec(cur); return m ? { [m[1]]: m[2] } : { old: cur }; };
  const say = (id, text) => { const cur = fb.result[id]; const o = asObj(cur); o[BUILD] = text; fb.result[id] = o; saveFb(); render(); };
  const resultLines = (id) => { const r = asObj(fb.result[id]); return Object.keys(r).filter((k) => k !== "old").sort((a, b) => (a === "before" ? -1 : b === "before" ? 1 : 0)).map((k) => k.toUpperCase() + ": " + r[k]); };



  // ---------- the announcer: the lab says what it is doing, on the screen, before it does it ----------
  const LIVE_KEY = "signal-below-lab-live";
  let live = { now: "", log: [] };
  try { live = Object.assign(live, JSON.parse(sessionStorage.getItem(LIVE_KEY) || "{}")); } catch (e) { /* keep in memory */ }
  const banner = document.createElement("div");
  banner.setAttribute("style", "position:fixed;top:12px;left:12px;max-width:min(640px,calc(100vw - 560px));z-index:2147483500;background:#111b;color:#ffd866;border:3px solid #ffd866;border-radius:12px;padding:12px 18px;font:700 19px/1.35 system-ui,sans-serif;pointer-events:none;display:none;box-shadow:0 6px 24px #000a");
  document.body.appendChild(banner);
  let bannerTimer = 0;
  function announce(text, ms = 7000) {
    live.now = text; live.log.push(new Date().toLocaleTimeString() + "  " + text); live.log = live.log.slice(-30);
    try { sessionStorage.setItem(LIVE_KEY, JSON.stringify(live)); } catch (e) { /* ignore */ }
    banner.textContent = "LAB: " + text; banner.style.display = "block"; clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { banner.style.display = "none"; }, ms);
    if (typeof render === "function" && root) render();
  }
  window.__labAnnounce = announce;
  // ---------- automatic fix checks ----------
  // Each check runs by itself on the build you are looking at, and says pass or fail in plain words.
  const CHECKS = [
    { id: "tab", bug: "tab", name: "Holding I opens the Armory once (no flicker)", needsRun: false, run: async () => {
        let flips = 0, last = armoryOpen(); key("keydown", "KeyI"); await sleep(60); if (armoryOpen() !== last) { flips++; last = armoryOpen(); }
        for (let i = 0; i < 8; i++) { key("keydown", "KeyI", { repeat: true }); await sleep(70); if (armoryOpen() !== last) { flips++; last = armoryOpen(); } }
        key("keyup", "KeyI"); if (armoryOpen()) { key("keydown", "KeyQ"); key("keyup", "KeyQ"); await sleep(150); }
        return { pass: flips === 1, detail: "the Armory flipped " + flips + " time(s); it should flip once" }; } },
    { id: "mouse", bug: "mouse", name: "Letting go of the mouse outside the game stops the attack", needsRun: true, run: async () => {
        const canvas = document.querySelector("canvas"), r0 = getRun(); if (!canvas || !r0 || r0.status !== "playing") return { pass: false, detail: "needs a run in progress" };
        const b = canvas.getBoundingClientRect(), opts = { button: 0, bubbles: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 };
        canvas.dispatchEvent(new MouseEvent("mousedown", opts)); await sleep(500); const c1 = getRun().player.chargeHoldMs;
        document.body.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true }));   // let go OUTSIDE the game
        await sleep(400); const c2 = getRun().player.chargeHoldMs;
        canvas.dispatchEvent(new MouseEvent("mouseup", opts)); await sleep(200);               // clean up for the next check
        return { pass: c1 > 100 && c2 < 50, detail: "charge was " + Math.round(c1) + " while held and " + Math.round(c2) + " after letting go outside (it should drop to 0)" }; } },
    { id: "corrupt", bug: "corrupt", name: "A broken save is kept as a copy and the player is told", needsRun: false, manual: true,
      start: async () => {
        const BROKEN_RAW = '{"version":5,"level":';
        announce("Breaking the TEST save on purpose. The page reloads in 2 seconds. Then I check that a copy of the broken save was kept and that a warning appears.", 5000);
        try { sessionStorage.setItem("lab-corrupt-orig", localStorage.getItem(SAVE_KEY) || ""); localStorage.removeItem(SAVE_KEY + "-broken-backup"); localStorage.setItem(SAVE_KEY, BROKEN_RAW); } catch (e) { return toast("Could not touch the test save: " + e.message); }
        await sleep(2000); later(["title", "corruptverify"]);
      } },
    { id: "sell", bug: "sell", name: "SELL ALL asks for a second tap before selling", needsRun: false, manual: true,
      start: async () => {
        announce("Filling the TEST vault with 256 items. The page reloads in 2 seconds. Then I tap SELL ALL once and check nothing was sold, tap again and check it sold.", 5000);
        try { patchSave(fillVault); } catch (e) { return toast("Could not prepare the test save: " + e.message); }
        await sleep(2000); later(["title", "armory", "sellcheck"]);
      } },
    { id: "victory", bug: "victory", name: "After winning, DEPLOY AGAIN banks your haul (800 gold)", needsRun: false, manual: true,
      start: async () => { announce("Going to floor 100 with 800 haul gold, winning, then pressing DEPLOY AGAIN. I compare your SAVED gold before and after. The page reloads in 2 seconds.", 6000); await sleep(2000); try { patchSave(unlockUpTo(100)); } catch (e) { return toast(e.message); } later(["title", "floor:100", "god", "gold:800", "clear", "lift", "wait:2500", "continue", "wait:1500", "victorycheck"]); } },
    { id: "xp", bug: "xp", name: "Extracting saves the XP you earned (no level-up needed)", needsRun: false, manual: true,
      start: async () => { announce("Starting floor 1, giving the hero some XP (no level-up), then pressing EXTRACT. I compare the XP in your SAVE. The page reloads in 2 seconds.", 6000); await sleep(2000); try { patchSave(unlockUpTo(1)); } catch (e) { return toast(e.message); } later(["title", "floor:1", "god", "xpgive", "clear", "lift", "wait:2000", "xpcheck"]); } },
    { id: "deploymid", bug: "deploymid", name: "Armory DEPLOY is off while a floor-clear haul is unbanked", needsRun: false, manual: true,
      start: async () => { announce("Starting floor 1 with 500 haul gold, clearing the floor, then opening the Armory. I look for the DEPLOY button. The page reloads in 2 seconds.", 6000); await sleep(2000); try { patchSave(unlockUpTo(1)); } catch (e) { return toast(e.message); } later(["title", "floor:1", "god", "gold:500", "clear", "lift", "wait:2000", "armory", "tab:FIELD BOOK \\(", "tab:1\\. MAP", "wait:600", "deploycheck"]); } },
    { id: "dash", bug: "dash", name: "After a dash, standing still means zero speed (feet stop)", needsRun: true, run: async () => {
        const r0 = getRun(); if (!r0 || r0.status !== "playing") return { pass: false, inconclusive: true, detail: "needs a run in progress" };
        // The dash must really start, or the result means nothing: try up to 3 times (it has a short cooldown).
        let started = false, peak = 0;
        for (let i = 0; i < 3 && !started; i++) {
          key("keydown", "Space"); await sleep(70); const q = getRun(); peak = Math.hypot(q.player.vx, q.player.vy); key("keyup", "Space");
          if (peak > 100) started = true; else await sleep(1000);
        }
        if (!started) return { pass: false, inconclusive: true, detail: "the dash did not start (speed right after pressing Space was only " + Math.round(peak) + "), so this test could not run" };
        await sleep(900);
        const r1 = getRun(), v = Math.hypot(r1.player.vx, r1.player.vy);
        return { pass: v < 10, detail: "the dash started (speed " + Math.round(peak) + "). One second later, standing still, the stored speed is " + Math.round(v) + " (it should be 0)" }; } },
    // NOTE: this check is last on purpose: on the BEFORE build it freezes the game, so nothing can run after it.
    { id: "loop", bug: "loopdies", name: "The game keeps running after one failed frame", needsRun: true, run: async () => {
        const r0 = getRun(); if (!r0 || r0.status !== "playing") return { pass: false, detail: "needs a run in progress" };
        const x0 = r0.player.x, proto = CanvasRenderingContext2D.prototype, names = ["fillRect", "drawImage", "clearRect", "fillText"], orig = {}; let thrown = false;
        for (const n of names) { orig[n] = proto[n]; proto[n] = function (...a) { if (!thrown) { thrown = true; for (const m of names) proto[m] = orig[m]; throw new Error("Bug Lab: pretend drawing error"); } return orig[n].apply(this, a); }; }
        key("keydown", "KeyD"); await sleep(1000); key("keyup", "KeyD"); for (const m of names) proto[m] = orig[m];
        const moved = Math.round(getRun().player.x - x0); return { pass: moved > 40, detail: "after one forced drawing error the hero walked " + moved + " px (a working game walks about 150)" }; } },
  ];
  const CHECK_OF_BUG = Object.fromEntries(CHECKS.map((c) => [c.bug, c.id]));
  const verdict = (id) => {
    const r = fb.check[id] || {}; let b = r.before; const f = r.fixed;
    if (f && f.inconclusive) return ["COULD NOT TEST on the fixed build. Run it again", "#9aa7bd"];
    if (f && !f.pass) return ["STILL BROKEN", "#ff6b6b"];
    if (b && b.inconclusive) b = null;
    if (f && f.pass && b && !b.pass) return ["FIXED  (it failed before, it passes now)", "#2fbf71"];
    if (f && f.pass && b && b.pass) return ["PASSES ON BOTH (it was not broken in this test)", "#ffd866"];
    if (f && f.pass) return ["PASSES NOW. Not proven yet: run it on the BEFORE build too", "#ffd866"];
    if (b && !b.pass) return ["BROKEN BEFORE. Not tested on the fixed build yet", "#ffa94d"];
    return ["NOT TESTED YET", "#9aa7bd"];
  };
  async function runChecks(only) {
    const todo = CHECKS.filter((c) => !c.manual && (!only || only.includes(c.id)));
    for (const [i, c] of todo.entries()) {
      announce("Check " + (i + 1) + " of " + todo.length + ": " + c.name, 5000); await sleep(900);
      let res; try { res = await c.run(); } catch (e) { res = { pass: false, detail: "the check itself failed: " + e.message }; }
      fb.check[c.id] = Object.assign(fb.check[c.id] || {}, { [BUILD]: { pass: !!res.pass, detail: res.detail, inconclusive: !!res.inconclusive } }); saveFb();
      announce((res.inconclusive ? "COULD NOT TEST: " : res.pass ? "PASSED: " : "FAILED: ") + c.name + ". " + res.detail, 6000);
      await sleep(1200);
    }
  }
  const runAllChecks = () => { const r = getRun(); if (r && r.status === "playing") return runChecks(); return trip(["floor:1", "god", "wait:800", "checks"], true); };
  // ---------- the bug list ----------
  // status: open | test (fixed in the test copy) | partly | rework (waiting for his rework) | newfound
  const P = {
    canvas: (label) => ({ get: () => document.querySelector("canvas"), label }),
    text: (re, label) => ({ get: () => findByText(re), label }),
  };
  const AREAS = ["Menus and Armory", "Saving and progress", "Normal play", "Enemies on screen", "Bosses and deep floors"];
  const BUGS = [
    // ---- Menus and Armory ----
    { id: "tab", area: 0, sev: "annoying", status: "test", title: "Holding I or Tab flickers the Armory", what: "Holding the key made the Armory flash open and shut. Fixed in the test copy: one press, one open.",
      go: () => trip([], true), pin: P.text(/ARMORY & BOOK/i, "hold I here: does it flicker?"),
      actions: [{ label: "Hold I for 1 second", run: async () => {
        let flips = 0, last = armoryOpen(); key("keydown", "KeyI"); await sleep(60); if (armoryOpen() !== last) { flips++; last = armoryOpen(); }
        for (let i = 0; i < 8; i++) { key("keydown", "KeyI", { repeat: true }); await sleep(70); if (armoryOpen() !== last) { flips++; last = armoryOpen(); } }
        key("keyup", "KeyI"); say("tab", "the Armory changed state " + flips + " time(s). It ends " + (armoryOpen() ? "OPEN" : "CLOSED") + ". (Fixed = 1.)");
      } }] },
    { id: "equip", area: 0, sev: "annoying", status: "partly", title: "EQUIP BEST: wrong message, and saved twice", what: "It always said \"equipped\" even if nothing changed, and saved twice. The double save is fixed in the test copy. The message wording is waiting on your decision.",
      go: () => trip(["armory"], true), pin: P.text(/EQUIP BEST/, "EQUIP BEST"),
      actions: [{ label: "Press EQUIP BEST", run: async () => {
        if (!clickText(/EQUIP BEST/)) return say("equip", "Open the Armory first (Take me there).");
        await sleep(150);
        const t = findByText(/EQUIPPED BEST GEAR|ALREADY WEARING|VAULT FULL/);
        if (!t) return say("equip", "no message found on the page.");
        const r = t.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), visible = top === t || t.contains(top);
        pins.set("equip-toast", { get: () => findByText(/EQUIPPED BEST GEAR|ALREADY WEARING|VAULT FULL/), label: visible ? "message (visible)" : "the message is here but hidden", color: visible ? "#2fbf71" : "#ff3b3b" });
        say("equip", 'message = "' + norm(t.textContent) + '". Can the player see it? ' + (visible ? "YES" : "NO, the Armory covers it."));
      } }] },
    { id: "hidden", area: 0, sev: "unfair", status: "newfound", title: "Messages are hidden behind the Armory", what: "Anything the game says while the Armory is open (EQUIP BEST, vault full, save failed) is drawn behind the Armory panel, so you never see it. Confirmed for EQUIP BEST; the others use the same code.",
      go: () => trip(["armory"], true), pin: P.text(/EQUIP BEST/, "press this, then look for the message") },
    { id: "sell", area: 0, sev: "unfair", status: "open", title: "SELL has no \"are you sure\"", what: "SELL ALL and the rarity filter sell whole stacks in one click, with no confirmation and no undo.",
      go: () => trip(["armory"], true), pin: P.text(/SELL ALL/, "one click sells everything shown") },
    { id: "forge", area: 0, sev: "looks-wrong", status: "open", title: "Forge says +28% per star, speed gives +12%", what: "The Forge screen promises 28% more power per star on every stat, but speed only grows 12% per star.",
      go: () => trip(["armory", "tab:FUSION"], true), pin: P.text(/28%/, "this says 28%") },
    { id: "f110", area: 0, sev: "looks-wrong", status: "open", title: "BOSS F110 button starts the wrong floor", what: "On the Sector 11 map, BOSS F110 is clickable before floor 110 is unlocked. It says \"challenging F110\" but starts your current floor.",
      go: () => trip(["armory", "tab:FIELD BOOK \\(", "tab:1\\. MAP", "tab:S11"], true, () => patchSave(unlockUpTo(50))), pin: P.text(/BOSS F110/, "this button") },
    { id: "equipscore", area: 0, sev: "annoying", status: "rework", title: "EQUIP BEST ranks gear differently than the fight", what: "EQUIP BEST ranks gear by power times upgrade rank, not by the numbers the fight uses. Waiting for his gear rework.",
      go: () => trip(["armory"], true), pin: P.text(/EQUIP BEST/, "its score is not the fight's score") },
    { id: "gems", area: 0, sev: "annoying", status: "open", title: "Gems have nothing to spend them on", what: "The game collects gems, but no screen lets you spend them.",
      go: () => trip([], true), pin: P.text(/GEMS:/, "gems: nothing to buy") },
    { id: "corrupt", area: 0, sev: "unfair", status: "open", title: "A broken save is quietly replaced", what: "If the save file is damaged, the game starts a brand-new save and says nothing. Use the button to break the TEST save, then look. \"Restore my own save\" (under Go anywhere) puts it back.",
      go: () => trip([], true), pin: P.text(/CURRENT FLOOR/, "your level and floor"),
      actions: [{ label: "Break the test save", run: async () => { backupOnce(); localStorage.setItem(SAVE_KEY, '{"version":5,"level":'); setTimeout(() => location.reload(), 300); } }] },
    // ---- Saving and progress ----
    { id: "victory", area: 1, sev: "breaks-run", status: "open", title: "Victory screen: DEPLOY AGAIN loses your haul", what: "After beating floor 100, ENTER OVERDRIVE keeps your 800 gold. DEPLOY AGAIN starts a new run and the 800 is lost. Waiting on his call.",
      go: () => goFloor(100, ["god", "gold:800", "clear", "lift", "wait:1500"]), pin: P.text(/DEPLOY AGAIN/, "your 800 gold is not banked") },
    { id: "packlost", area: 1, sev: "unfair", status: "open", title: "Gear left in your pack is wiped on the next run", what: "If the vault is full when you extract, the gear that didn't fit stays in your pack and disappears when the next run starts.",
      go: () => trip(["armory"], true, () => patchSave(fillVault)), pin: P.text(/VAULT STACKS/, "vault full: extra gear has nowhere to go") },
    { id: "deploymid", area: 1, sev: "unfair", status: "open", title: "Armory DEPLOY in the middle of a floor may drop your haul", what: "From code reading only: opening the Armory mid-floor and pressing DEPLOY may start a new run and lose the carried loot. Needs a play check.",
      go: () => goFloor(1, ["god", "gold:500", "armory"]), pin: P.text(/DEPLOY F/, "press this with 500 haul gold") },
    { id: "xp", area: 1, sev: "unfair", status: "open", title: "XP is not saved when you extract", what: "XP from kills only reaches your saved profile when you level up. Extract before a level-up and the XP bar goes back.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("your XP and level (top bar)") },
    { id: "statlag", area: 1, sev: "annoying", status: "open", title: "New stat points only count on the next run", what: "Level-up stats go into your profile but the hero you are playing keeps the old numbers until the next run.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("stats: watch ATK and HP after a level-up") },
    { id: "nosave", area: 1, sev: "annoying", status: "open", title: "Nothing is saved while you play", what: "Progress is only saved when you extract, go down a floor, or die. Close the tab mid-run and the run is lost.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("nothing here is saved until you extract") },
    { id: "rarity", area: 1, sev: "unfair", status: "open", title: "Gear with an unknown rarity vanishes on save", what: "Not visible today. It will matter when new rarity tiers are added: any gear with a rarity name the game does not know is dropped.",
      go: () => trip(["armory"], true), pin: P.text(/VAULT STACKS/, "cannot show yet") },
    { id: "checksum", area: 1, sev: "annoying", status: "open", title: "The save checksum is never checked", what: "A checksum is written into every save but never compared on load, so a damaged save is not noticed.",
      go: () => trip([], true), pin: P.text(/CURRENT FLOOR/, "cannot show: it is inside the save code") },
    // ---- Normal play ----
    { id: "mouse", area: 2, sev: "annoying", status: "test", title: "Attack stays stuck after letting go off the game", what: "Hold the left mouse on the game, drag outside, let go. Before: the hero kept charging. Fixed in the test copy.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("let go of the mouse OUTSIDE this box") },
    { id: "dash", area: 2, sev: "breaks-run", status: "newfound", title: "Feet frozen when walking, running forever after a dash", what: "The legs never animate while you walk, then run non-stop after the first dash until you leave the floor. Cause: the stored speed is set by dash and never reset. Waiting on his OK.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("watch the hero's feet"),
      actions: [{ label: "Press Space (dash), then read the speed", run: async () => {
        const before = getRun(); const v0 = before ? Math.hypot(before.player.vx, before.player.vy) : -1;
        key("keydown", "Space"); await sleep(80); key("keyup", "Space"); await sleep(900);
        const after = getRun(); const v1 = after ? Math.hypot(after.player.vx, after.player.vy) : -1;
        say("dash", "stored speed before the dash = " + Math.round(v0) + ", one second after = " + Math.round(v1) + " while standing still. (It should be 0.)");
      } }] },
    { id: "swingsound", area: 2, sev: "looks-wrong", status: "open", title: "Swing sound plays before the slash lands", what: "The whoosh plays the moment you press attack, but the slash only happens when you release.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("press attack: sound now, slash on release") },
    { id: "quick", area: 2, sev: "annoying", status: "open", title: "A quick attack during cooldown is thrown away", what: "Press and release attack while the sword is still resetting and the game forgets the press.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("tap attack twice fast") },
    { id: "crates", area: 2, sev: "looks-wrong", status: "open", title: "Swings break crates behind you and through walls", what: "Your sword breaks crates on any side, even behind you or through a wall. Enemies already need a clear line.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("swing near a crate with a wall between") },
    { id: "mouseaim", area: 2, sev: "annoying", status: "open", title: "Mouse aim sticks over the keyboard", what: "After you aim with the mouse, the keyboard can no longer turn the hero until you hide the page.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("aim with the mouse, then try the keys") },
    { id: "descendcarry", area: 2, sev: "annoying", status: "open", title: "Going down a floor carries odd leftovers", what: "A dash right before DESCEND still gives invulnerability on the next floor, and some pop-ups carry over.",
      go: () => goFloor(1, ["god", "clear", "lift"]), pin: P.canvas("the lift") },
    { id: "descend25", area: 2, sev: "annoying", status: "partly", title: "DESCEND keeps only 25% of loot left on the floor", what: "A design choice we made. About 75% of loot you leave on the floor is gone. Say if you want a different number.",
      go: () => goFloor(1, ["god", "gold:400", "clear", "lift"]), pin: P.canvas("leave loot behind, then go down") },
    { id: "wedged", area: 2, sev: "annoying", status: "open", title: "Enemies can get wedged behind pillars", what: "An enemy chasing you can stop behind a pillar and not slide around it. Not seen in play yet.",
      go: () => goFloor(3, ["god"]), pin: P.canvas("walk behind a pillar") },
    // ---- Enemies on screen ----
    { id: "phaserring", area: 3, sev: "unfair", status: "open", title: "Phaser warning ring is on the wrong spot", what: "The ring shows where the Phaser is, but it lands 52 to 78 px from you on a random side.",
      go: () => goFloor(3, ["god", "kind:phaser"]), pin: P.canvas("the ring is here, the Phaser lands elsewhere") },
    { id: "archivist", area: 3, sev: "unfair", status: "open", title: "Archivist Null's blink gives no landing warning", what: "The floor 40 boss's ring marks where it IS, but it blinks to a random spot and fires from there.",
      go: () => goFloor(40, ["god"]), pin: P.canvas("watch the ring, then where he lands") },
    { id: "mimicart", area: 3, sev: "looks-wrong", status: "open", title: "The Mimic never uses its new art", what: "The four new Mimic pictures are in the game but the Mimic still draws with the old grid art.",
      go: () => goFloor(3, ["god", "kind:mimic"]), pin: P.canvas("the Mimic's picture") },
    { id: "f70art", area: 3, sev: "looks-wrong", status: "open", title: "Floor 70 boss uses the training dummy picture", what: "DUMMY'S REVENGE uses the dummy sprite for both frames, so it never animates. Could be a joke on purpose.",
      go: () => goFloor(70, ["god"]), pin: P.canvas("the boss's picture") },
    { id: "bossshrink", area: 3, sev: "looks-wrong", status: "open", title: "The boss shrinks when its fight starts", what: "The boss is drawn bigger in its intro than in the fight, so it visibly jumps smaller.",
      go: () => goFloor(10, ["god"]), pin: P.canvas("the boss: watch its size when the fight starts") },
    { id: "deadboss", area: 3, sev: "looks-wrong", status: "open", title: "A dying boss is drawn on top of everything", what: "While a boss is dying it ignores draw order and is painted over everything else.",
      go: () => goFloor(10, ["god"]), pin: P.canvas("kill the boss and watch it fall") },
    { id: "flyerhover", area: 3, sev: "looks-wrong", status: "open", title: "Flyers are drawn higher than where they can be hit", what: "A flyer hovers 14 px above its ground spot, but you can only hit it when it is low. Hard to tell when.",
      go: () => goFloor(3, ["god", "kind:flyer"]), pin: P.canvas("the flyer and its shadow") },
    { id: "overdrive", area: 3, sev: "looks-wrong", status: "open", title: "The Overdrive boss promises a trick it does not have", what: "The apex boss after floor 100 is called DIMENSIONAL IMITATION but only walks and hits.",
      go: () => goFloor(110, ["god"]), pin: P.canvas("the boss bar's ability name") },
    { id: "lore", area: 3, sev: "looks-wrong", status: "test", title: "Lore text now matches your document", what: "7 boss stories and 7 enemy descriptions now use the document's wording in the Field Book. Fixed in the test copy.",
      go: () => trip(["armory", "tab:FIELD BOOK \\(", "tab:4\\. ENEMIES"], true, () => patchSave(unlockEnemies)), pin: P.text(/Once guards for the complex/, "new wording") },
    // ---- Bosses and deep floors ----
    { id: "shotsfreeze", area: 4, sev: "annoying", status: "open", title: "Shots freeze in the air when a boss falls", what: "Enemy shots stop moving during the boss death scene and are only cleared when you go down.",
      go: () => goFloor(10, ["god"]), pin: P.canvas("shots in the air when the boss dies") },
    { id: "bossdying", area: 4, sev: "annoying", status: "open", title: "The boss death scene waits for the room to clear", what: "If helpers are still alive when the boss falls, the death scene waits instead of playing.",
      go: () => goFloor(30, ["god"]), pin: P.canvas("the boss falls while helpers live") },
    { id: "drones", area: 4, sev: "annoying", status: "open", title: "Drones can spawn inside walls", what: "The floor 70 boss's drones appear at a fixed spot with no wall check.",
      go: () => goFloor(70, ["god"]), pin: P.canvas("where the drones appear") },
    { id: "charge", area: 4, sev: "unfair", status: "open", title: "The floor 90 boss charges through pillars", what: "The charge only stops at the room edge, so it goes straight through pillars.",
      go: () => goFloor(90, ["god"]), pin: P.canvas("the charge path") },
    { id: "icicles", area: 4, sev: "looks-wrong", status: "partly", title: "Icicles ignore walls", what: "Shots now stop at walls, but the floor 50 boss's icicles still land inside them.",
      go: () => goFloor(50, ["god"]), pin: P.canvas("icicle shadows near walls") },
    { id: "tp70", area: 4, sev: "unfair", status: "partly", title: "Floor 70 teleport can still land close", what: "It now keeps the farthest of 6 tries, but if all are close it lands close.",
      go: () => goFloor(70, ["god"]), pin: P.canvas("where the boss teleports") },
    { id: "scale", area: 4, sev: "unfair", status: "open", title: "Enemies hit harder as your attack goes up", what: "Enemy damage grows with your attack stat, with no limit, so upgrading can make fights harder.",
      go: () => goFloor(30, []), pin: P.canvas("watch the damage numbers") },
    { id: "f100hit", area: 4, sev: "unfair", status: "open", title: "A floor 100 boss hit can be huge", what: "The Sovereign's swing is about 550 before your attack counts, so one hit can kill.",
      go: () => goFloor(100, []), pin: P.canvas("the boss's swing") },
    { id: "hpscale", area: 4, sev: "breaks-run", status: "open", title: "Deep enemies have far more health than your damage grows", what: "Enemy health is about 17 times higher by floor 100 but your damage does not scale with depth.",
      go: () => goFloor(60, ["god"]), pin: P.canvas("how long a normal enemy takes to die") },
    { id: "f70boss", area: 4, sev: "breaks-run", status: "open", title: "Floor 70 boss (Dummy's Revenge) is close to impossible", what: "It never moves or attacks itself. It sends 3 Demo-Drone bombs every 2 seconds with no limit (9 alive at once), each blast is about 207 (62 if you guard), and it teleports away every time you hit it, so you keep running back through new bombs.",
      go: () => goFloor(70, ["god"]), pin: P.canvas("the boss on the right keeps sending bombs, and jumps away when hit"),
      actions: [{ label: "Fight it for real (no god mode, you can die)", run: async () => { announce("Going to floor 70 WITHOUT god mode, so you can lose. The page reloads in 2 seconds.", 6000); await sleep(2000); goFloor(70, []); } }] },
    { id: "guard100", area: 4, sev: "unfair", status: "open", title: "Sovereign's barrage ignores an empty guard", what: "When your stamina bar is empty, the Sovereign's shots do full damage through your guard.",
      go: () => goFloor(100, ["god"]), pin: P.canvas("guard with an empty stamina bar") },
    { id: "defeattext", area: 1, sev: "unfair", status: "open", title: "Defeat message says gear \"dropped\", but it is deleted", what: "When you die, the screen says some gear was dropped in the shaft. The gear is simply gone and cannot be picked up.",
      go: () => goFloor(1, ["armory"]), pin: P.canvas("die once and read the message") },
    { id: "toasttimer", area: 1, sev: "annoying", status: "open", title: "Pop-up messages can vanish early", what: "A new message does not restart the timer of the one before it, so it can disappear too soon.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("pick up two things quickly") },
    // ---- hidden machinery ----
    { id: "loopdies", area: 1, sev: "breaks-run", status: "test", title: "One drawing error can freeze the whole game", what: "If a single frame failed to draw, the game loop stopped and never restarted. Fixed in the test copy: the loop always continues and shows a short note. The button forces one failure so you can see it.",
      go: () => goFloor(1, ["god"]), pin: P.canvas("the game screen: one frame will fail"),
      actions: [{ label: "Make one frame fail, then walk", run: async () => {
        const r0 = getRun(); if (!r0 || r0.status !== "playing") return say("loopdies", "Start a run first (press Take me there).");
        const x0 = r0.player.x, proto = CanvasRenderingContext2D.prototype, names = ["fillRect", "drawImage", "clearRect", "fillText"], orig = {};
        let thrown = false;
        for (const n of names) { orig[n] = proto[n]; proto[n] = function (...a) { if (!thrown) { thrown = true; for (const m of names) proto[m] = orig[m]; throw new Error("Bug Lab: pretend drawing error"); } return orig[n].apply(this, a); }; }
        key("keydown", "KeyD"); await sleep(1000); key("keyup", "KeyD");
        for (const m of names) proto[m] = orig[m];
        const x1 = getRun().player.x, moved = Math.round(x1 - x0), note = !!findByText(/THE GAME KEEPS RUNNING/);
        say("loopdies", "a drawing error was forced once (it happened: " + (thrown ? "yes" : "no") + "). Afterwards the hero walked " + moved + " px (a working game walks about 150). Message shown: " + (note ? "yes" : "no") + ". " + (moved > 40 ? "THE GAME KEPT RUNNING." : "THE GAME FROZE."));
      } }] },
    { id: "armorydraw", area: 1, sev: "annoying", status: "open", title: "The game keeps drawing behind the Armory", what: "While the Armory is open, the game screen keeps redrawing underneath it, wasting effort.",
      go: () => goFloor(1, ["god", "armory"]), pin: P.text(/GEAR & VAULT/, "the game keeps drawing under this") },
    { id: "music", area: 1, sev: "annoying", status: "open", title: "Music change can be dropped", what: "A music mode change that arrives during the short corrupted-sound window is thrown away.",
      go: () => trip([], true), pin: P.text(/THE SIGNAL BELOW/, "cannot show easily") },
  ];
  const STATUS = { open: ["Still open", "#ff8a7a"], test: ["Fixed in the test copy", "#6fe3c1"], partly: ["Partly fixed", "#ffd866"], rework: ["Waiting for his rework", "#9aa7bd"], newfound: ["New today", "#7fb8ff"] };
  const SEV = { "breaks-run": "Breaks the run", unfair: "Unfair", annoying: "Annoying", "looks-wrong": "Looks wrong" };

  // ---------- how we score a bug ----------
  // Priority score = how much it hurts the player (harm) + how many players meet it (reach).
  const HARM = { blocker: [40, "Can stop you playing, or make a run impossible"], loss: [25, "Can lose your gold, XP or gear"], unfair: [15, "Makes a fight unfair, or the controls do the wrong thing"], annoying: [8, "Annoying, but you keep playing"], polish: [3, "Only how it looks, sounds or reads"] };
  const REACH = { all: [15, "Everyone, every run"], often: [10, "Often, in normal play"], some: [5, "Sometimes, or only on one floor"], rare: [0, "Rare, or only deep in the game"] };
  const TYPE = { bug: ["🐞", "Bug", "The game does something we did not mean."], balance: ["⚖️", "Balance", "It works as coded, but the numbers feel unfair."], design: ["🎛️", "Design choice", "It works as designed. You may want it different."], feature: ["🧩", "Missing feature", "Something promised or expected that is not built."], looks: ["🎨", "Looks or sound", "Only how it looks or sounds."], text: ["📝", "Text", "Only the wording."] };
  const SYS = { fight: "Fighting and controls", engine: "Rules and saving", ui: "Menus and screens", art: "Art and sound", text: "Text and lore", numbers: "Numbers and balance" };
  const TIERS = { 1: ["P1", "Fix first", "#ff6b6b"], 2: ["P2", "Fix soon", "#ffa94d"], 3: ["P3", "When we can", "#ffd866"], 4: ["P4", "Polish", "#7fb8ff"] };
  // id: [type, system, harm, reach, how sure, evidence]
  const CLS = {
    tab: ["bug", "ui", "annoying", "some", "code", "own reading + demo"], equip: ["bug", "ui", "polish", "often", "code", "tested in Chrome"], hidden: ["bug", "ui", "unfair", "often", "code", "tested in Chrome"],
    sell: ["feature", "ui", "loss", "some", "code", "own reading"], forge: ["text", "ui", "polish", "often", "code", "MM3-0044"], f110: ["bug", "ui", "annoying", "rare", "code", "MM3-0042"],
    equipscore: ["design", "numbers", "annoying", "often", "code", "own reading"], gems: ["feature", "ui", "annoying", "often", "code", "own reading"], corrupt: ["bug", "engine", "loss", "some", "code", "own reading"],
    victory: ["bug", "engine", "loss", "some", "code", "MM3-0050"], packlost: ["bug", "engine", "loss", "some", "code", "MM3-0049"], deploymid: ["bug", "engine", "loss", "some", "guess", "own reading, needs a play check"],
    xp: ["bug", "engine", "loss", "often", "code", "MM3-0033"], statlag: ["bug", "engine", "annoying", "often", "code", "MM3-0033"], nosave: ["design", "engine", "loss", "some", "code", "own reading"],
    rarity: ["bug", "engine", "loss", "rare", "code", "own reading (not visible today)"], checksum: ["bug", "engine", "polish", "rare", "code", "MM3 + own reading"], defeattext: ["text", "text", "unfair", "often", "code", "own reading"],
    mouse: ["bug", "fight", "unfair", "often", "code", "MM3-0043"], dash: ["bug", "art", "polish", "all", "code", "MM3-0050 (partly) + own search of the code"], swingsound: ["looks", "art", "polish", "all", "code", "MM3-0043"],
    quick: ["bug", "fight", "unfair", "all", "code", "MM3-0045"], crates: ["bug", "fight", "polish", "often", "code", "own reading"], mouseaim: ["bug", "fight", "unfair", "some", "code", "MM3-0034"],
    descendcarry: ["bug", "engine", "annoying", "often", "code", "MM3-0036"], descend25: ["design", "engine", "annoying", "all", "code", "our own choice"], wedged: ["bug", "fight", "unfair", "rare", "guess", "not seen in play; would be a blocker if a room cannot be cleared"],
    phaserring: ["bug", "fight", "unfair", "often", "code", "MM3-0040"], archivist: ["bug", "fight", "unfair", "some", "code", "MM3-0041"], mimicart: ["looks", "art", "polish", "some", "code", "own reading"],
    f70art: ["looks", "art", "polish", "some", "code", "own reading (may be a joke)"], bossshrink: ["looks", "art", "polish", "some", "code", "own reading"], deadboss: ["looks", "art", "polish", "some", "code", "own reading"],
    flyerhover: ["looks", "art", "annoying", "often", "guess", "own reading"], overdrive: ["feature", "fight", "annoying", "rare", "code", "own reading"], lore: ["text", "text", "polish", "often", "code", "checked in Chrome"],
    shotsfreeze: ["bug", "fight", "annoying", "some", "code", "MM3-0036"], bossdying: ["bug", "engine", "annoying", "some", "code", "MM3-0048 (weak)"], drones: ["bug", "fight", "unfair", "some", "code", "MM3-0038"],
    charge: ["bug", "fight", "annoying", "some", "code", "MM3-0046"], icicles: ["bug", "fight", "annoying", "some", "code", "own reading"], tp70: ["bug", "fight", "annoying", "some", "code", "MM3-0025"],
    scale: ["balance", "numbers", "unfair", "often", "code", "own reading"], f70boss: ["balance", "numbers", "blocker", "rare", "code", "Gauntlet probe 2026-12-16 + own reading"], f100hit: ["balance", "numbers", "loss", "some", "guess", "own reading, needs a numbers check"], hpscale: ["balance", "numbers", "blocker", "some", "guess", "own reading, needs a numbers check"],
    guard100: ["balance", "numbers", "unfair", "some", "guess", "MM3-0026 (mixed)"], loopdies: ["bug", "engine", "blocker", "some", "code", "MM3-0050"], armorydraw: ["bug", "engine", "polish", "often", "code", "MM3-0029"],
    music: ["bug", "art", "polish", "some", "code", "own reading"], toasttimer: ["bug", "ui", "polish", "some", "code", "MM3-0029"],
  };
  for (const b of BUGS) { const c = CLS[b.id] || ["bug", "engine", "annoying", "some", "guess", "not classified"]; Object.assign(b, { type: c[0], sys: c[1], harm: c[2], reach: c[3], sure: c[4], ev: c[5], score: HARM[c[2]][0] + REACH[c[3]][0] }); b.tier = b.score >= 45 ? 1 : b.score >= 30 ? 2 : b.score >= 15 ? 3 : 4; }

  // ---------- the systems behind the bugs ----------
  // Each bug points at the SYSTEM that should be fixed once, instead of fixing each bug alone.
  const PATS = {
    C: { n: "Never fail silently", engine: true, order: 1, effort: "S", risk: "low", ev: "MM3-0050: the loop freeze is real. MM3-0051: fix as a system rule 0.98",
      root: "When something goes wrong (a drawing error, a bad save, a full vault, a hidden warning), the game does nothing or says nothing. So one small error can freeze the game or lose your stuff without a word.",
      fix: "Two small rules. 1) The game loop always keeps going, even if one frame breaks. 2) Anything that cannot happen says so, in a message the player can SEE (drawn above the Armory), and risky buttons ask first.",
      first: "Start with a safety net around the game loop (a few lines). Then show messages above the Armory.", keeps: "How the game plays does not change." },
    A: { n: "One door for everything you earn", engine: true, order: 2, effort: "M", risk: "medium", ev: "MM3-0051: extract banks the gold (0.98), a new run ignores carried gold (0.91). 'Only door' unsure (0.51)",
      root: "Gold, XP and gear move from your run into your save in several different places (extract, victory, die, go down), and each does it a little differently. Whatever one forgets, you lose.",
      fix: "One function decides what you keep. Every way a run can end uses it.",
      first: "Make the victory screen's DEPLOY AGAIN use the same banking as EXTRACT. He decides what victory keeps.", keeps: "Today's keep rules stay, unless he chooses to change one." },
    G: { n: "Numbers in one table", engine: true, order: 3, effort: "M", risk: "medium", ev: "own reading; needs a numbers printout before any change",
      root: "Enemy health, damage and how they grow by floor are spread around the code, so nobody can see when they get unfair.",
      fix: "Put the numbers in one table, then print what floors 1, 10, 50 and 100 look like.",
      first: "Print the table first. Change nothing until he has seen it.", keeps: "No number changes until he picks one." },
    D: { n: "One place for the controls", engine: true, order: 4, effort: "S", risk: "low", ev: "MM3-0043, MM3-0045, MM3-0034",
      root: "The keyboard and mouse are handled in several spots, each with its own gaps (letting go off the game, key repeat, a press during cooldown).",
      fix: "Read all keys and mouse buttons in one place, and remember a press for a moment.",
      first: "Already done in the test copy: mouse release and key repeat. Next: remember a quick attack for 1/8 second (his OK).", keeps: "The controls stay the same." },
    F: { n: "One wall check for everything", engine: true, order: 5, effort: "M", risk: "medium", ev: "MM3-0051: crates 0.86, charge 0.93, drones 0.71 skip the wall check",
      root: "Shots and slashes already stop at walls, but crates, drone spawns, charges and teleports each do their own thing and skip the check.",
      fix: "Use the same \"can something stand or pass here?\" check for all of them.",
      first: "Pull the check we already have into one helper that changes nothing, then point the others at it one at a time.", keeps: "How shots and slashes work does not change." },
    E: { n: "Draw what the rules use", engine: false, order: 6, effort: "M", risk: "low", ev: "MM3-0040, MM3-0041, MM3-0044",
      root: "The screen works out its own idea of what is happening, so it drifts from the real rules: a warning ring in the wrong spot, feet that never walk, text that says +28% when the game gives +12%.",
      fix: "The rules save the answer (where the Phaser will land, whether the hero is moving), and the screen draws exactly that.",
      first: "Fix the feet first: make \"moving\" come from real movement. Then the warning rings.", keeps: "Damage and speed stay the same." },
    B: { n: "One list of rules per game mode", engine: true, order: 7, effort: "M", risk: "medium", ev: "own reading: about 28 mode checks in the screen file, 6 in the engine",
      root: "The game is always in one mode (playing, boss dying, victory...). Many separate lines of code each check the mode, so a few get forgotten.",
      fix: "One table says what is allowed in each mode.",
      first: "Put the Armory/DEPLOY rules we already have into that table, with no change in behavior.", keeps: "The rules you already have stay." },
    X: { n: "One-off (no system behind it)", engine: false, order: 8, effort: "M", risk: "low", ev: "own reading",
      root: "A feature that was never built. Nothing else is wrong because of it.", fix: "Decide if you want it, then build it.", first: "His design call.", keeps: "-" },
  };
  const PATOF = { victory: "A", packlost: "A", xp: "A", statlag: "A", defeattext: "A", deploymid: "A", nosave: "A", descend25: "A",
    armorydraw: "B", shotsfreeze: "B", bossdying: "B", music: "B", descendcarry: "B",
    loopdies: "C", corrupt: "C", rarity: "C", checksum: "C", hidden: "C", sell: "C", equip: "C", f110: "C", toasttimer: "C",
    tab: "D", mouse: "D", quick: "D", mouseaim: "D", swingsound: "D",
    phaserring: "E", archivist: "E", mimicart: "E", f70art: "E", bossshrink: "E", deadboss: "E", flyerhover: "E", forge: "E", overdrive: "E", lore: "E", equipscore: "E", dash: "E",
    crates: "F", wedged: "F", drones: "F", charge: "F", icicles: "F", tp70: "F",
    scale: "G", f70boss: "G", f100hit: "G", hpscale: "G", guard100: "G", gems: "X" };
  for (const b of BUGS) b.pat = PATOF[b.id] || "X";
  const patBugs = (k) => BUGS.filter((b) => b.pat === k);
  const patLeverage = (k) => patBugs(k).filter((b) => b.status !== "test").reduce((s, b) => s + b.score, 0);

  // ---------- go-anywhere tools ----------
  const TOOLS = [
    ["Title screen", () => trip([], true)], ["Armory", () => trip(["armory"], true)],
    ["Field Book: Map", () => trip(["armory", "tab:FIELD BOOK \\(", "tab:1\\. MAP"], true)],
    ["Field Book: Enemies", () => trip(["armory", "tab:FIELD BOOK \\(", "tab:4\\. ENEMIES"], true, () => patchSave(unlockEnemies))],
    ["Field Book: Bosses", () => trip(["armory", "tab:FIELD BOOK \\(", "tab:5\\. BOSSES"], true, () => patchSave(unlockUpTo(110)))],
  ];
  const INRUN = [["God mode on (no blinking)", () => trip(["god"])], ["God mode off", () => trip(["nogod"])], ["Heal", () => trip(["heal"])], ["Kill everything", () => trip(["clear"])], ["Go to the lift", () => trip(["lift"])], ["+500 haul gold", () => trip(["gold:500"])]];
  const SAVE_TOOLS = [
    ["Fill the vault", () => { patchSave(fillVault); location.reload(); }],
    ["+5000 gold", () => { patchSave((p) => { p.gold = (p.gold || 0) + 5000; }); location.reload(); }],
    ["Restore my own save", () => { const b = localStorage.getItem("lab-save-backup"); if (b) { localStorage.setItem(SAVE_KEY, b); location.reload(); } else toast("No backup yet: it is made the first time the lab changes the test save."); }],
  ];

  // ---------- the panel ----------
  const host = document.createElement("div");
  host.id = "bug-lab-host";
  host.setAttribute("style", "position:fixed;top:0;right:0;bottom:0;z-index:2147483600");
  document.body.appendChild(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font-family:system-ui,sans-serif}
    .p{height:100vh;width:min(var(--w,520px),96vw);overflow:auto;background:#0f151e;color:#eef3fa;border-left:3px solid #6fe3c1;font-size:15px;line-height:1.5}
    .h{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#18222f;position:sticky;top:0;z-index:2;gap:8px}
    .h b{color:#6fe3c1;font-size:17px}.tag{background:#6fe3c1;color:#08110e;border-radius:99px;padding:1px 9px;font-weight:700;margin-left:8px;font-size:12px}
    .c{padding:10px 14px 30px}.m{color:#a9b6cb;font-size:13px}
    button{cursor:pointer;background:#1f2c3d;color:#eef3fa;border:1px solid #3a4a62;border-radius:8px;padding:7px 12px;margin:4px 6px 0 0;font-size:14px}
    button:hover{border-color:#6fe3c1}button.go{background:#17483b;border-color:#6fe3c1;font-weight:700}button.on{border-color:#6fe3c1;background:#17382f}
    button.ok.on{border-color:#2fbf71;background:#134127}button.no.on{border-color:#ff6b6b;background:#451b1b}button.later.on{border-color:#ffd866;background:#3d3412}
    .card{background:#141c28;border:1px solid #2b3547;border-radius:12px;padding:14px;margin:10px 0}
    .card h3{margin:4px 0 6px;font-size:19px;line-height:1.25}.chip{display:inline-block;border-radius:99px;padding:1px 10px;font-size:12px;font-weight:700;border:1px solid currentColor;margin-right:6px}
    .what{font-size:16px;margin:8px 0}.r{background:#0a1017;border-radius:8px;padding:8px 10px;margin-top:8px;color:#ffd866}
    input,textarea{width:100%;background:#0a1017;color:#eef3fa;border:1px solid #3a4a62;border-radius:8px;padding:8px;font-size:14px;margin-top:6px}textarea{min-height:100px}
    .li{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;cursor:pointer}.li:hover{background:#18222f}.li.sel{background:#1c2c3a;outline:1px solid #6fe3c1}
    .dot{width:10px;height:10px;border-radius:50%;background:#3a4a62;flex:none}.ar{margin:14px 0 4px;color:#6fe3c1;font-weight:700;font-size:13px;letter-spacing:.04em;text-transform:uppercase}
    details{margin:8px 0}summary{cursor:pointer;color:#6fe3c1;font-weight:700}
    .nav{display:flex;justify-content:space-between;align-items:center;gap:6px}</style>
    <div class="p" id="pp"><div class="h"><span><b>Bug Lab</b><span class="tag">v${VERSION}</span><span class="tag" id="bt" style="background:#2b3547;color:#eef3fa"></span></span><span><button id="wd"></button><button id="tg">hide</button></span></div><div class="c" id="body"></div></div>`;
  const $r = (s) => root.querySelector(s);
  $r("#bt").textContent = BUILD + " build";
  let collapsed = false;
  const applyWidth = () => { $r("#pp").style.setProperty("--w", fb.wide ? "760px" : "520px"); $r("#wd").textContent = fb.wide ? "Narrower" : "Wider"; };
  $r("#wd").onclick = () => { fb.wide = !fb.wide; saveFb(); applyWidth(); };
  $r("#tg").onclick = () => { collapsed = !collapsed; $r("#body").style.display = collapsed ? "none" : ""; $r("#pp").style.width = collapsed ? "170px" : ""; $r("#tg").textContent = collapsed ? "show" : "hide"; };
  applyWidth();

  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); for (const k of kids) e.append(k); return e; };
  const chip = (label, fn, cls) => el("button", { className: cls || "", textContent: label, onclick: async () => { tripLabel = label; try { await fn(); } catch (e) { toast("Could not do that: " + e.message); } } });
  const TYPE_ORDER = Object.keys(TYPE);
  const visibleBugs = () => {
    let v = BUGS.map((b, i) => [b, i]).filter(([b]) =>
      (fb.filter === "all" || (fb.filter === "open" && b.status !== "test") || (fb.filter === "test" && b.status === "test") || (fb.filter === "todo" && !fb.verdict[b.id])) &&
      (!fb.tier || fb.tier === "all" || b.tier === +fb.tier) && (!fb.type || fb.type === "all" || b.type === fb.type));
    const cmp = fb.sort === "pat" ? (a, b) => PATS[a[0].pat].order - PATS[b[0].pat].order || b[0].score - a[0].score : fb.sort === "area" ? (a, b) => a[0].area - b[0].area || b[0].score - a[0].score : fb.sort === "type" ? (a, b) => TYPE_ORDER.indexOf(a[0].type) - TYPE_ORDER.indexOf(b[0].type) || b[0].score - a[0].score : (a, b) => b[0].score - a[0].score || a[0].area - b[0].area;
    return v.sort(cmp);
  };
  function select(i) { fb.sel = i; saveFb(); pins.clear(); render(); }
  function step(dir) { const v = visibleBugs(); if (!v.length) return; const pos = Math.max(0, v.findIndex(([, i]) => i === fb.sel)); select(v[(pos + dir + v.length) % v.length][1]); }

  function render() {
    const b = $r("#body"); b.replaceChildren();
    if (toastMsg) b.append(el("div", { className: "r", textContent: toastMsg }));
    const bug = BUGS[Math.min(fb.sel, BUGS.length - 1)];
    // what the lab is doing right now
    const wl = el("div", { className: "card", style: "border-color:#ffd866" });
    wl.append(el("div", { className: "m", textContent: "WHAT THE LAB IS DOING" }), el("div", { className: "what", style: "color:#ffd866", textContent: live.now || "Nothing yet. When the lab or Claude runs a test, it says so here first." }));
    const lg = el("details"); lg.append(el("summary", { textContent: "Recent activity (" + live.log.length + ")" })); for (const l of live.log.slice(-10).reverse()) lg.append(el("div", { className: "m", textContent: l })); wl.append(lg); b.append(wl);
    // fix scoreboard: the plain answer to "is it fixed?"
    const sb = el("div", { className: "card" });
    sb.append(el("h3", { textContent: "Are the fixes working?" }), el("div", { className: "m", textContent: "You are looking at the " + BUILD.toUpperCase() + " build. Run the checks here, switch the build, run them again, and each line says FIXED or STILL BROKEN." }));
    sb.append(chip("Run all checks on this build", runAllChecks, "go"));
    for (const c of CHECKS) {
      const v = verdict(c.id), r = fb.check[c.id] || {};
      const row = el("div", { style: "margin-top:10px;padding-top:8px;border-top:1px solid #2b3547" });
      row.append(el("div", { textContent: c.name, style: "font-weight:700" }), el("div", { textContent: v[0], style: "color:" + v[1] + ";font-weight:800;font-size:16px" }));
      for (const k of ["before", "fixed"]) if (r[k]) row.append(el("div", { className: "m", textContent: k.toUpperCase() + ": " + (r[k].inconclusive ? "could not test" : r[k].pass ? "passed" : "failed") + " - " + r[k].detail }));
      if (c.manual) row.append(chip("Run this check (the page reloads)", () => c.start()));
      sb.append(row);
    }
    b.append(sb);
    // scorecard, sort, filters
    const sc0 = el("div", { className: "card" });
    sc0.append(el("div", { className: "m", textContent: "Scorecard: how many bugs in each priority (click to show only those)" }));
    const tr = el("div"); tr.append(chip("All " + BUGS.length, () => { fb.tier = "all"; saveFb(); render(); }, !fb.tier || fb.tier === "all" ? "on" : ""));
    for (const n of [1, 2, 3, 4]) { const k = BUGS.filter((x) => x.tier === n).length, f = BUGS.filter((x) => x.tier === n && x.status !== "test").length; const bt = chip(TIERS[n][0] + " " + TIERS[n][1] + ": " + k, () => { fb.tier = String(n); saveFb(); render(); }, fb.tier === String(n) ? "on" : ""); bt.style.borderColor = TIERS[n][2]; bt.title = f + " not yet fixed"; tr.append(bt); }
    sc0.append(tr);
    const ty = el("div"); ty.append(el("span", { className: "m", textContent: "Kind: " }), chip("all", () => { fb.type = "all"; saveFb(); render(); }, !fb.type || fb.type === "all" ? "on" : ""));
    for (const k of TYPE_ORDER) ty.append(chip(TYPE[k][0] + " " + TYPE[k][1] + " " + BUGS.filter((x) => x.type === k).length, () => { fb.type = k; saveFb(); render(); }, fb.type === k ? "on" : ""));
    sc0.append(ty);
    const so = el("div"); so.append(el("span", { className: "m", textContent: "Sort by: " }));
    for (const [v, l] of [["score", "Fix first"], ["pat", "Fix the system"], ["area", "Where in the game"], ["type", "Kind"]]) so.append(chip(l, () => { fb.sort = v; saveFb(); render(); }, (fb.sort || "score") === v ? "on" : ""));
    sc0.append(so);
    const fr = el("div"); fr.append(el("span", { className: "m", textContent: "Show: " }));
    for (const [v, l] of [["all", "everything"], ["open", "not fixed"], ["test", "fixed in test"], ["todo", "not answered yet"]]) fr.append(chip(l, () => { fb.filter = v; saveFb(); render(); }, fb.filter === v ? "on" : ""));
    sc0.append(fr);
    const how = el("details"); how.append(el("summary", { textContent: "How we score (read this once)" }));
    how.append(el("div", { className: "what", textContent: "Score = how much it HURTS + how many players SEE it." }));
    for (const [k, v] of Object.entries(HARM)) how.append(el("div", { className: "m", textContent: "Hurts +" + v[0] + ": " + v[1] }));
    for (const [k, v] of Object.entries(REACH)) how.append(el("div", { className: "m", textContent: "Seen by +" + v[0] + ": " + v[1] }));
    how.append(el("div", { className: "m", textContent: "P1 = 45 or more. P2 = 30 to 44. P3 = 15 to 29. P4 = under 15." }));
    for (const [k, v] of Object.entries(TYPE)) how.append(el("div", { className: "m", textContent: v[0] + " " + v[1] + ": " + v[2] }));
    how.append(el("div", { className: "m", textContent: "\"Guess\" means we have not proven it in play yet." }));
    sc0.append(how); b.append(sc0);
    // the walker card
    const d = el("div", { className: "card" });
    const nav = el("div", { className: "nav" });
    nav.append(chip("◀ Previous", () => step(-1)), el("span", { className: "m", textContent: "Bug " + (BUGS.indexOf(bug) + 1) + " of " + BUGS.length + " · " + AREAS[bug.area] }), chip("Next ▶", () => step(1)));
    d.append(nav);
    const [sl, sc] = STATUS[bug.status];
    d.append(el("div", {}, Object.assign(el("span", { className: "chip", textContent: sl }), { style: "color:" + sc }), el("span", { className: "chip", textContent: SEV[bug.sev] || bug.sev, style: "color:#a9b6cb" })));
    const ck = CHECK_OF_BUG[bug.id];
    if (ck) { const v = verdict(ck); d.append(el("div", { className: "r", style: "color:" + v[1] + ";font-weight:800", textContent: "Automatic check: " + v[0] })); }
    const tc = TIERS[bug.tier];
    d.append(el("div", {}, Object.assign(el("span", { className: "chip", textContent: tc[0] + " " + tc[1] + " · score " + bug.score }), { style: "color:" + tc[2] }), el("span", { className: "chip", textContent: TYPE[bug.type][0] + " " + TYPE[bug.type][1], style: "color:#cfe0f5" }), el("span", { className: "chip", textContent: SYS[bug.sys], style: "color:#a9b6cb" })));
    d.append(el("h3", { textContent: bug.title }), el("div", { className: "what", textContent: bug.what }));
    d.append(el("div", { className: "m", textContent: "Hurts: " + HARM[bug.harm][1] + " (+" + HARM[bug.harm][0] + ")" }), el("div", { className: "m", textContent: "Seen by: " + REACH[bug.reach][1] + " (+" + REACH[bug.reach][0] + ")" }), el("div", { className: "m", textContent: (bug.sure === "guess" ? "A guess, not proven yet. " : "Checked in the code. ") + "Evidence: " + bug.ev }));
    const pt = PATS[bug.pat];
    const rc = el("div", { className: "r", style: "color:#cfe0f5" }); rc.append(el("b", { textContent: (pt.engine ? "System problem: " : "Not a system problem: ") + pt.n }), el("div", { className: "m", textContent: "Fix it once for all " + patBugs(bug.pat).length + " related bugs. First step: " + pt.first }));
    rc.append(chip("Open this system", () => { fb.sort = "pat"; saveFb(); render(); }));
    d.append(rc);
    const pinned = pins.has(bug.id);
    d.append(chip("Take me there", () => { tripLabel = bug.title; pins.clear(); return bug.go(); }, "go"), chip(pinned ? "Hide red box" : "Show red box", () => { pinned ? pins.delete(bug.id) : pins.set(bug.id, { get: bug.pin.get, label: bug.pin.label }); draw(); render(); }));
    for (const a of bug.actions || []) d.append(chip(a.label, async () => { try { await a.run(); } catch (e) { say(bug.id, "problem: " + e.message); } }));
    for (const line of resultLines(bug.id)) d.append(el("div", { className: "r", textContent: line }));
    const row = el("div", { className: "m", textContent: "Your answer:" });
    const opts = bug.status === "test" ? [["ok", "Fix looks right", "ok"], ["no", "Fix is not right", "no"], ["later", "Not sure", "later"]] : [["ok", "Yes, fix this", "ok"], ["no", "Not a bug, leave it", "no"], ["later", "Later", "later"]];
    const brow = el("div"); for (const [v, l, c] of opts) brow.append(el("button", { className: c + (fb.verdict[bug.id] === v ? " on" : ""), textContent: l, onclick: () => { fb.verdict[bug.id] = v; saveFb(); render(); } }));
    const note = el("input", { placeholder: "Your note: what you saw, what it should do", value: fb.note[bug.id] || "" });
    note.oninput = () => { fb.note[bug.id] = note.value; saveFb(); };
    d.append(row, brow, note); b.append(d);
    // the list
    b.append(el("div", { className: "ar", textContent: "The list (click one)" }));
    let lastKey = null;
    for (const [x, i] of visibleBugs()) {
      const keyOf = (y) => fb.sort === "pat" ? "s" + y.pat : fb.sort === "area" ? "a" + y.area : fb.sort === "type" ? "t" + y.type : "p" + y.tier;
      const sk = keyOf(x);
      if (sk !== lastKey) {
        lastKey = sk;
        const cnt = visibleBugs().filter(([y]) => keyOf(y) === sk).length;
        if (fb.sort === "pat") {
          const k = x.pat, pp = PATS[k], card = el("div", { className: "card" });
          card.append(el("div", { className: "chip", textContent: "Step " + pp.order + " · effort " + pp.effort + " · risk " + pp.risk, style: "color:#6fe3c1" }), el("h3", { textContent: pp.n + " (" + patBugs(k).length + " bugs, " + patBugs(k).filter((y) => y.status !== "test").length + " not fixed)" }),
            el("div", { className: "m", textContent: (pp.engine ? "A system problem. " : "") + "Points waiting to be fixed in this group: " + patLeverage(k) }),
            el("div", { className: "what", textContent: "Why they happen: " + pp.root }), el("div", { className: "what", textContent: "Recommended fix: " + pp.fix }),
            el("div", { className: "m", textContent: "First step: " + pp.first }), el("div", { className: "m", textContent: "What stays the same: " + pp.keeps }), el("div", { className: "m", textContent: "Evidence: " + pp.ev }));
          b.append(card);
        } else b.append(el("div", { className: "ar", textContent: (fb.sort === "area" ? AREAS[x.area] : fb.sort === "type" ? TYPE[x.type][0] + " " + TYPE[x.type][1] : TIERS[x.tier][0] + " " + TIERS[x.tier][1]) + " (" + cnt + ")" }));
      }
      const li = el("div", { className: "li" + (i === fb.sel ? " sel" : "") });
      const v = fb.verdict[x.id];
      li.append(el("span", { className: "dot", style: "background:" + (v === "ok" ? "#2fbf71" : v === "no" ? "#ff6b6b" : v === "later" ? "#ffd866" : "#3a4a62") }), el("b", { textContent: String(x.score), style: "color:" + TIERS[x.tier][2] + ";min-width:26px" }), el("span", { textContent: TYPE[x.type][0] + " " + x.title }), el("span", { className: "m", style: "margin-left:auto;color:" + STATUS[x.status][1], textContent: STATUS[x.status][0] }));
      li.onclick = () => select(i); b.append(li);
    }
    // go anywhere
    const g = el("details"); g.append(el("summary", { textContent: "Go anywhere (test copy only)" }));
    const fl = el("input", { type: "number", min: "1", max: "110", placeholder: "floor 1 to 110" }); fl.style.width = "150px";
    g.append(fl, chip("Go to floor", () => goFloor(Math.max(1, Math.min(110, +fl.value || 1)), ["god"])));
    const bs = el("div"); bs.append(el("span", { className: "m", textContent: "Bosses: " }));
    for (const f of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110]) bs.append(chip("F" + f, () => goFloor(f, ["god"])));
    g.append(bs, el("div", { className: "m", textContent: "Screens:" })); for (const [l, fn] of TOOLS) g.append(chip(l, fn));
    g.append(el("div", { className: "m", textContent: "While in a run:" })); for (const [l, fn] of INRUN) g.append(chip(l, fn));
    g.append(el("div", { className: "m", textContent: "Test save:" })); for (const [l, fn] of SAVE_TOOLS) g.append(chip(l, fn));
    const run = getRun(); g.append(el("div", { className: "m", textContent: run ? "Game state: " + run.status : "Game state: not found" }));
    b.append(g);
    // marks
    const mk = el("details"); mk.append(el("summary", { textContent: "Mark a problem anywhere" }), el("div", { className: "m", textContent: "Click Draw a box, drag on the game, then type what is wrong." }), chip("Draw a box", startMark), chip("Clear my boxes", () => { fb.marks = []; saveFb(); draw(); render(); }));
    fb.marks.forEach((m, i) => mk.append(el("div", { className: "m", textContent: "#" + (i + 1) + " (" + m.build + ") " + m.note }))); b.append(mk);
    // send back
    const ex = el("details", { open: true }); ex.append(el("summary", { textContent: "Your answers so far" }), el("textarea", { id: "ex", readOnly: true }), chip("Copy", () => { const t = $r("#ex"); t.select(); try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand("copy"); } }));
    b.append(ex); renderExport();
  }
  function renderExport() {
    const t = $r("#ex"); if (!t) return;
    const W = { ok: "YES, FIX THIS", no: "NOT A BUG", later: "LATER" }, W2 = { ok: "FIX LOOKS RIGHT", no: "FIX NOT RIGHT", later: "NOT SURE" };
    const L = ["Bug Lab v" + VERSION + " feedback (build: " + BUILD + ")"];
    for (const b of BUGS) { const v = fb.verdict[b.id]; if (!v && !fb.note[b.id]) continue; L.push("- " + b.title + ": " + ((b.status === "test" ? W2 : W)[v] || "(no answer)") + (fb.note[b.id] ? " | " + fb.note[b.id] : "")); for (const line of resultLines(b.id)) L.push("    " + line); }
    fb.marks.forEach((m, i) => L.push("- Mark #" + (i + 1) + " [" + m.build + "] at x" + Math.round(m.x) + " y" + Math.round(m.y) + ": " + m.note));
    L.push("", "Answered " + BUGS.filter((b) => fb.verdict[b.id]).length + " of " + BUGS.length);
    t.value = L.join("\n");
  }
  function startMark() {
    const cover = document.createElement("div");
    cover.setAttribute("style", "position:fixed;inset:0;cursor:crosshair;z-index:2147483300;background:#0000");
    document.body.appendChild(cover);
    let sx, sy, live = null;
    cover.onmousedown = (e) => { sx = e.clientX; sy = e.clientY; };
    cover.onmousemove = (e) => { if (sx == null) return; live = { left: Math.min(sx, e.clientX), top: Math.min(sy, e.clientY), width: Math.abs(e.clientX - sx), height: Math.abs(e.clientY - sy) }; pins.set("live", { get: () => live, label: "", color: "#3b9bff" }); };
    cover.onmouseup = () => {
      cover.remove(); pins.delete("live");
      if (!live || live.width < 8 || live.height < 8) { draw(); return; }
      fb.marks.push({ x: live.left, y: live.top, w: live.width, h: live.height, note: "", build: BUILD, path: location.pathname });
      saveFb(); draw(); render();
      const last = fb.marks.length - 1;
      const inp = el("input", { placeholder: "what is wrong with box #" + (last + 1) + "? Type, then press Enter" });
      inp.onkeydown = (e) => { if (e.key === "Enter") { fb.marks[last].note = inp.value; saveFb(); draw(); render(); } };
      $r("#body").prepend(inp); inp.focus();
    };
  }
  window.__labFeedback = () => JSON.parse(JSON.stringify({ version: VERSION, build: BUILD, verdict: fb.verdict, note: fb.note, result: fb.result, marks: fb.marks }));
  render();
  resumePending();
})();
