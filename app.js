(function () {
  "use strict";

  const DATA = window.QUIZ_DATA;
  const Q = DATA.questions;
  const TOPICS = DATA.topics;
  const SOURCES = DATA.sources || ["Kérdések"];
  const TOPIC_SRC = DATA.topicSource || TOPICS.map(() => 0);
  const BY_ID = new Map(Q.map((q) => [q.id, q]));
  const TYPE_LABEL = { tf: "Igaz / Hamis", single: "Egy helyes válasz", multi: "Több helyes válasz", fill: "Kiegészítés" };
  const TYPES = Object.keys(TYPE_LABEL);
  const STORE_KEY = "sportped-quiz-progress-v1";
  const SETTINGS_KEY = "sportped-quiz-settings-v1";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const range = (n) => Array.from({ length: n }, (_, i) => i);

  // ---------- persistence ----------
  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ } }
  let progress = load(STORE_KEY, {}); // id -> {s: seen, c: correct, w: last answer wrong}
  const settings = Object.assign({ offTopics: [], types: TYPES.slice(), count: "25", mode: "practice", source: "0" }, load(SETTINGS_KEY, {}));
  if (settings.topics && !load(SETTINGS_KEY, {}).offTopics) {
    // older saved settings listed the checked topics; keep those choices
    settings.offTopics = TOPICS.map((_, i) => i).filter((i) => TOPIC_SRC[i] === 0 && !settings.topics.includes(i));
  }
  delete settings.topics;
  if (!(settings.source === "all" || SOURCES[+settings.source])) settings.source = "0";
  const srcOk = (i) => settings.source === "all" || TOPIC_SRC[i] === +settings.source;
  const visibleTopics = () => TOPICS.map((_, i) => i).filter(srcOk);
  const srcQs = () => Q.filter((q) => srcOk(q.topic));

  function record(q, ok) {
    const p = progress[q.id] || { s: 0, c: 0, w: false };
    p.s++; if (ok) p.c++; p.w = !ok;
    progress[q.id] = p;
    save(STORE_KEY, progress);
  }

  // ---------- setup screen ----------
  function renderSetup() {
    const sq = srcQs(), vt = visibleTopics();
    $("totalLine").textContent = `${sq.length} kérdés, ${vt.length} témakör. A haladásod ebben a böngészőben mentődik.`;
    $("footCount").textContent = `${Q.length} kérdés`;
    $("sourceSeg").innerHTML = SOURCES.map((name, i) => {
      const n = Q.filter((q) => TOPIC_SRC[q.topic] === i).length;
      return `<button type="button" data-v="${i}">${esc(name)} <em>${n}</em></button>`;
    }).join("") + (SOURCES.length > 1 ? `<button type="button" data-v="all">Mindkettő <em>${Q.length}</em></button>` : "");
    $("sourcePanel").hidden = SOURCES.length < 2;
    setSeg("sourceSeg", settings.source);
    $("topicList").innerHTML = vt.map((i) => {
      const n = Q.filter((q) => q.topic === i).length;
      const tag = settings.source === "all" ? `<small class="src-tag">${esc(SOURCES[TOPIC_SRC[i]])}</small>` : "";
      return `<label class="check"><input type="checkbox" name="topic" value="${i}" ${settings.offTopics.includes(i) ? "" : "checked"}> <span>${esc(TOPICS[i])}${tag}</span><em>${n}</em></label>`;
    }).join("");
    $("typeList").innerHTML = TYPES.map((t) => {
      const n = sq.filter((q) => q.type === t).length;
      return `<label class="check chip"><input type="checkbox" name="type" value="${t}" ${settings.types.includes(t) ? "checked" : ""}> <span>${TYPE_LABEL[t]}</span><em>${n}</em></label>`;
    }).join("");
    setSeg("countSeg", settings.count);
    setSeg("modeSeg", settings.mode);
    updateModeHint();
    updatePool();
    renderProgressTable();
    renderTopStats();
  }

  function setSeg(id, v) {
    $(id).querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  }
  function readSettings() {
    document.querySelectorAll("input[name=topic]").forEach((i) => {
      const v = +i.value, off = settings.offTopics.includes(v);
      if (i.checked && off) settings.offTopics = settings.offTopics.filter((x) => x !== v);
      if (!i.checked && !off) settings.offTopics.push(v);
    });
    settings.types = [...document.querySelectorAll("input[name=type]:checked")].map((i) => i.value);
    save(SETTINGS_KEY, settings);
  }
  function currentPool() {
    readSettings();
    const onlyWrong = $("onlyWrong").checked, onlyNew = $("onlyNew").checked;
    return Q.filter((q) => srcOk(q.topic) && !settings.offTopics.includes(q.topic) && settings.types.includes(q.type)
      && (!onlyWrong || (progress[q.id] && progress[q.id].w))
      && (!onlyNew || !progress[q.id]));
  }
  function updatePool() {
    const n = currentPool().length;
    const want = settings.count === "all" ? n : Math.min(n, +settings.count);
    $("poolInfo").textContent = n ? `${n} kérdés felel meg a szűrésnek – ${want} kerül a kvízbe.` : "Nincs a szűrésnek megfelelő kérdés.";
    $("startBtn").disabled = !n;
  }
  function updateModeHint() {
    $("modeHint").textContent = settings.mode === "practice"
      ? "Minden kérdés után azonnal látod a helyes választ."
      : "A válaszokat csak a végén értékeljük, közben vissza is lapozhatsz.";
  }
  function renderProgressTable() {
    const rows = visibleTopics().map((i) => {
      const t = TOPICS[i];
      const qs = Q.filter((q) => q.topic === i);
      const seen = qs.filter((q) => progress[q.id]);
      const tries = seen.reduce((a, q) => a + progress[q.id].s, 0);
      const good = seen.reduce((a, q) => a + progress[q.id].c, 0);
      const wrongNow = seen.filter((q) => progress[q.id].w).length;
      const pct = tries ? Math.round((good / tries) * 100) + "%" : "–";
      return `<tr><td>${esc(t)}</td><td>${seen.length}/${qs.length}</td><td>${pct}</td><td>${wrongNow}</td></tr>`;
    }).join("");
    $("progressTable").innerHTML = `<table><thead><tr><th>Témakör</th><th>Látott</th><th>Pontosság</th><th>Utoljára hibás</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function renderTopStats() {
    const seen = Object.keys(progress).length;
    $("topStats").textContent = seen ? `${seen}/${Q.length} kérdést láttál már` : "";
  }

  // ---------- quiz ----------
  let run = null; // {items:[], i, mode}

  function makeItem(q) {
    const it = { q, checked: false, ok: null, resp: null };
    if (q.type === "single" || q.type === "multi") it.order = shuffle(range(q.options.length));
    if (q.type === "fill") it.blankOrder = q.blanks.map((b) => shuffle(range(b.length)));
    if (q.type === "multi") it.resp = [];
    if (q.type === "fill") it.resp = q.blanks.map(() => null);
    return it;
  }

  function startRun(questions, mode) {
    run = { items: questions.map(makeItem), i: 0, mode };
    show("quiz");
    renderQuestion();
  }

  function startFromSetup() {
    const pool = shuffle(currentPool());
    const n = settings.count === "all" ? pool.length : Math.min(pool.length, +settings.count);
    if (!n) return;
    startRun(pool.slice(0, n), settings.mode);
  }

  function show(screen) {
    ["setup", "quiz", "result"].forEach((s) => { $(s).hidden = s !== screen; });
    window.scrollTo(0, 0);
  }

  function renderQuestion() {
    const it = run.items[run.i], q = it.q;
    const total = run.items.length;
    $("barFill").style.width = `${(run.i / total) * 100}%`;
    $("qCounter").textContent = `${run.i + 1}. / ${total}`;
    const done = run.items.filter((x) => x.checked);
    $("qScore").textContent = run.mode === "practice" && done.length ? `Helyes: ${done.filter((x) => x.ok).length}/${done.length}` : "";
    $("qType").textContent = TYPE_LABEL[q.type];
    $("qTopic").textContent = TOPICS[q.topic];

    let html = "";
    if (q.type === "tf") {
      html = `<p class="q-text">${esc(q.q)}</p><div class="tf-row">
        <button type="button" class="opt tf" data-v="true"><kbd>1</kbd> Igaz</button>
        <button type="button" class="opt tf" data-v="false"><kbd>2</kbd> Hamis</button></div>`;
    } else if (q.type === "single" || q.type === "multi") {
      html = `<p class="q-text">${esc(q.q)}</p>`;
      if (q.type === "multi") html += `<p class="q-sub">Jelöld be az összes helyes választ.</p>`;
      html += `<div class="opts">` + it.order.map((oi, k) =>
        `<button type="button" class="opt ${q.type}" data-v="${oi}"><span class="box"></span><kbd>${k + 1}</kbd><span class="opt-text">${esc(q.options[oi])}</span></button>`).join("") + `</div>`;
    } else {
      html = `<p class="q-sub">Válaszd ki a hiányzó részeket.</p><p class="q-text fill-text">`;
      q.parts.forEach((part, bi) => {
        html += esc(part);
        if (bi < q.blanks.length) {
          html += `<select class="blank" data-b="${bi}"><option value="">– válassz –</option>` +
            it.blankOrder[bi].map((oi) => `<option value="${oi}">${esc(q.blanks[bi][oi])}</option>`).join("") + `</select>`;
        }
      });
      html += `</p>`;
    }
    $("qBody").innerHTML = html;
    restoreResponse(it);
    $("feedback").hidden = true;
    $("prevBtn").hidden = !(run.mode === "exam" && run.i > 0);
    $("skipBtn").hidden = run.mode === "exam" || it.checked;
    $("checkBtn").hidden = run.mode === "exam" || it.checked;
    $("nextBtn").hidden = run.mode === "practice" && !it.checked;
    $("nextBtn").textContent = run.i === total - 1 ? "Eredmény" : "Következő";
    if (it.checked) showFeedback(it);
    updateCheckEnabled();
  }

  function restoreResponse(it) {
    const q = it.q;
    if (q.type === "tf" && it.resp !== null) selectBtn(String(it.resp));
    if (q.type === "single" && it.resp !== null) selectBtn(String(it.resp));
    if (q.type === "multi") it.resp.forEach((v) => mark(String(v), true));
    if (q.type === "fill") document.querySelectorAll("select.blank").forEach((s) => { const v = it.resp[+s.dataset.b]; s.value = v === null ? "" : String(v); });
  }
  function selectBtn(v) { document.querySelectorAll("#qBody .opt").forEach((b) => b.classList.toggle("sel", b.dataset.v === v)); }
  function mark(v, on) { const b = document.querySelector(`#qBody .opt[data-v="${v}"]`); if (b) b.classList.toggle("sel", on); }

  function hasAnswer(it) {
    const q = it.q;
    if (q.type === "multi") return it.resp.length > 0;
    if (q.type === "fill") return it.resp.every((v) => v !== null);
    return it.resp !== null;
  }
  function updateCheckEnabled() {
    const it = run.items[run.i];
    $("checkBtn").disabled = !hasAnswer(it);
  }

  function choose(v) {
    const it = run.items[run.i];
    if (it.checked) return;
    const q = it.q;
    if (q.type === "tf") { it.resp = v === "true"; selectBtn(v); }
    else if (q.type === "single") { it.resp = +v; selectBtn(v); }
    else if (q.type === "multi") {
      const n = +v, k = it.resp.indexOf(n);
      if (k >= 0) it.resp.splice(k, 1); else it.resp.push(n);
      mark(v, k < 0);
    }
    updateCheckEnabled();
  }

  function grade(it) {
    const q = it.q;
    if (!hasAnswer(it)) return false;
    if (q.type === "tf") return it.resp === q.answer;
    if (q.type === "single") return it.resp === q.correct[0];
    if (q.type === "multi") return it.resp.length === q.correct.length && q.correct.every((c) => it.resp.includes(c));
    return it.resp.every((v) => v === 0);
  }

  function check() {
    const it = run.items[run.i];
    if (it.checked || !hasAnswer(it)) return;
    it.checked = true;
    it.ok = grade(it);
    record(it.q, it.ok);
    renderQuestion();
  }

  function correctText(q) {
    if (q.type === "tf") return q.answer ? "Igaz" : "Hamis";
    if (q.type === "single") return q.options[q.correct[0]];
    if (q.type === "multi") return q.correct.map((c) => q.options[c]).join(" · ");
    return q.parts.map((p, i) => p + (i < q.blanks.length ? `⟨${q.blanks[i][0]}⟩` : "")).join("");
  }

  function showFeedback(it) {
    const q = it.q;
    document.querySelectorAll("#qBody .opt").forEach((b) => {
      b.disabled = true;
      let right;
      if (q.type === "tf") right = String(q.answer) === b.dataset.v;
      else right = q.correct.includes(+b.dataset.v);
      if (right) b.classList.add("right");
      else if (b.classList.contains("sel")) b.classList.add("wrong");
      if (right && !b.classList.contains("sel") && q.type === "multi") b.classList.add("missed");
    });
    document.querySelectorAll("select.blank").forEach((s) => {
      s.disabled = true;
      const ok = s.value === "0";
      s.classList.add(ok ? "right" : "wrong");
      if (!ok) {
        const tip = document.createElement("span");
        tip.className = "blank-fix";
        tip.textContent = q.blanks[+s.dataset.b][0];
        s.after(tip);
      }
    });
    const fb = $("feedback");
    let html = it.ok ? `<strong>Helyes!</strong>` : (hasAnswer(it) ? `<strong>Nem egészen.</strong>` : `<strong>Kihagyva.</strong>`);
    if (!it.ok && (q.type === "tf" || q.type === "single")) html += ` A helyes válasz: <b>${esc(correctText(q))}</b>`;
    if (!it.ok && q.type === "multi") html += ` A zölddel jelölt válaszok a helyesek.`;
    if (!it.ok && q.type === "fill") html += ` A helyes kifejezések zölddel jelennek meg a mezők mellett.`;
    if (q.note) html += `<p class="note">${esc(q.note)}</p>`;
    fb.innerHTML = html;
    fb.className = "feedback " + (it.ok ? "ok" : "bad");
    fb.hidden = false;
  }

  function next() {
    const it = run.items[run.i];
    if (run.mode === "practice" && !it.checked) return;
    if (run.i < run.items.length - 1) { run.i++; renderQuestion(); }
    else finish();
  }
  function prev() { if (run.i > 0) { run.i--; renderQuestion(); } }
  function skip() {
    const it = run.items[run.i];
    if (it.checked) return next();
    it.checked = true; it.ok = false; it.skipped = true;
    renderQuestion();
  }

  function finish() {
    if (run.mode === "exam") {
      run.items.forEach((it) => {
        if (it.checked) return;
        it.checked = true;
        it.ok = grade(it);
        if (hasAnswer(it)) record(it.q, it.ok); else it.skipped = true;
      });
    }
    run.items.forEach((it) => { if (!it.checked) { it.checked = true; it.ok = false; it.skipped = true; } });
    const total = run.items.length, good = run.items.filter((x) => x.ok).length;
    const pct = total ? Math.round((good / total) * 100) : 0;
    $("scoreBig").innerHTML = `<span class="pct ${pct >= 80 ? "ok" : pct >= 50 ? "mid" : "bad"}">${pct}%</span><span>${good} / ${total} helyes</span>`;
    $("scoreByType").innerHTML = TYPES.map((t) => {
      const xs = run.items.filter((x) => x.q.type === t);
      if (!xs.length) return "";
      return `<div><b>${TYPE_LABEL[t]}</b><span>${xs.filter((x) => x.ok).length}/${xs.length}</span></div>`;
    }).join("");
    const wrong = run.items.filter((x) => !x.ok);
    $("retryWrongBtn").hidden = !wrong.length;
    $("reviewTitle").textContent = wrong.length ? `Hibás vagy kihagyott kérdések (${wrong.length})` : "Minden válasz helyes – szép munka!";
    $("review").innerHTML = wrong.map((x) => {
      const q = x.q;
      const title = q.type === "fill" ? q.parts.join(" ___ ") : q.q;
      return `<div class="rev"><div class="tags"><span class="tag">${TYPE_LABEL[q.type]}</span><span class="tag muted">${esc(TOPICS[q.topic])}</span></div>
        <p class="q-text small">${esc(title)}</p>
        <p class="rev-a"><span>Te:</span> ${esc(yourText(x))}</p>
        <p class="rev-a good"><span>Helyes:</span> ${esc(correctText(q))}</p>
        ${q.note ? `<p class="note">${esc(q.note)}</p>` : ""}</div>`;
    }).join("");
    run.wrong = wrong.map((x) => x.q);
    $("barFill").style.width = "100%";
    show("result");
    renderTopStats();
  }

  function yourText(it) {
    const q = it.q;
    if (it.skipped || !hasAnswer(it)) return "(nincs válasz)";
    if (q.type === "tf") return it.resp ? "Igaz" : "Hamis";
    if (q.type === "single") return q.options[it.resp];
    if (q.type === "multi") return it.resp.map((c) => q.options[c]).join(" · ");
    return q.parts.map((p, i) => p + (i < q.blanks.length ? `⟨${q.blanks[i][it.resp[i]]}⟩` : "")).join("");
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const t = e.target;
    const seg = t.closest(".seg button");
    if (seg) {
      const id = seg.parentElement.id;
      if (id === "countSeg") settings.count = seg.dataset.v;
      if (id === "modeSeg") { settings.mode = seg.dataset.v; updateModeHint(); }
      if (id === "sourceSeg") { readSettings(); settings.source = seg.dataset.v; save(SETTINGS_KEY, settings); renderSetup(); return; }
      setSeg(id, seg.dataset.v); save(SETTINGS_KEY, settings); updatePool();
      return;
    }
    if (t.dataset.all === "topics" || t.dataset.none === "topics") {
      document.querySelectorAll("input[name=topic]").forEach((i) => { i.checked = !!t.dataset.all; });
      updatePool(); return;
    }
    const opt = t.closest("#qBody .opt");
    if (opt && !opt.disabled) choose(opt.dataset.v);
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches("input[name=topic], input[name=type], #onlyWrong, #onlyNew")) updatePool();
    if (e.target.matches("select.blank")) {
      const it = run.items[run.i];
      it.resp[+e.target.dataset.b] = e.target.value === "" ? null : +e.target.value;
      updateCheckEnabled();
    }
  });
  $("startBtn").onclick = startFromSetup;
  $("checkBtn").onclick = check;
  $("nextBtn").onclick = next;
  $("prevBtn").onclick = prev;
  $("skipBtn").onclick = skip;
  $("quitBtn").onclick = () => { if (confirm("Befejezed a kvízt? A megválaszolt kérdések kiértékelésre kerülnek.")) finish(); };
  $("againBtn").onclick = () => { show("setup"); renderSetup(); };
  $("homeBtn").onclick = () => {
    if (!$("quiz").hidden && !confirm("Kilépsz a kvízből? Az eddigi válaszok elvesznek.")) return;
    show("setup"); renderSetup();
  };
  $("retryWrongBtn").onclick = () => { if (run && run.wrong.length) startRun(shuffle(run.wrong), run.mode); };
  $("resetBtn").onclick = () => {
    if (!confirm("Biztosan törlöd a teljes haladásodat? Ez nem vonható vissza.")) return;
    progress = {}; save(STORE_KEY, progress); renderSetup();
  };

  document.addEventListener("keydown", (e) => {
    if ($("quiz").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") {
      if (e.key !== "Enter" || e.target.tagName === "SELECT") return;
    }
    const it = run.items[run.i];
    if (/^[1-9]$/.test(e.key)) {
      const btns = document.querySelectorAll("#qBody .opt");
      const b = btns[+e.key - 1];
      if (b && !b.disabled) { choose(b.dataset.v); e.preventDefault(); }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (run.mode === "practice" && !it.checked) check(); else next();
    } else if (e.key === "ArrowLeft" && run.mode === "exam") prev();
    else if (e.key === "ArrowRight" && run.mode === "exam") next();
  });

  renderSetup();
})();
