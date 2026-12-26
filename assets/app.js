(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // 写真は、画面に入ったときに0.3秒で現れる（トップの大きい写真と、動きを減らす設定は除く）
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const seen = new IntersectionObserver((list) => list.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      seen.unobserve(target);
      const show = () => target.classList.add("is-in");
      if (target.complete) show(); else ["load", "error"].forEach((n) => target.addEventListener(n, show, { once: true }));
    }), { threshold: 0.2 });
    $$("main img:not([fetchpriority])").forEach((i) => { i.classList.add("fade"); seen.observe(i); });
  }

  // メニュー
  const btn = $(".menu-btn"), nav = $("#gnav");
  const setMenu = (open) => { btn.setAttribute("aria-expanded", open); nav.classList.toggle("open", open); };
  btn.addEventListener("click", () => setMenu(btn.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); btn.focus(); } });

  // コース切替（再読込なし・ハッシュを更新）
  const tabs = $(".tabs");
  if (tabs) {
    const links = $$("a", tabs), ids = links.map((a) => a.hash.slice(1));
    const select = (id) => {
      links.forEach((a) => (a.hash === "#" + id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
      ids.forEach((i) => document.getElementById(i).classList.toggle("on", i === id));
    };
    const fromHash = () => {
      const id = location.hash.slice(1);
      if (ids.includes(id)) { select(id); tabs.scrollIntoView({ block: "start" }); }
      else if (!$("[data-panel].on")) select(ids[0]);
    };
    links.forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", a.hash); select(a.hash.slice(1)); }));
    addEventListener("hashchange", fromHash);
    fromHash();
    addEventListener("load", () => { if (ids.includes(location.hash.slice(1))) tabs.scrollIntoView({ block: "start" }); });
  }

  // 入力中・キーボード表示中は下の固定ボタンを隠す
  const fab = $(".fab");
  const typing = (el) => el && el.matches && el.matches("input, select, textarea");
  document.addEventListener("focusin", (e) => { if (typing(e.target)) fab.hidden = true; });
  document.addEventListener("focusout", () => setTimeout(() => { fab.hidden = typing(document.activeElement); }, 100));

  // よくある質問（JavaScriptが無効なときは、すべて開いたまま）
  $$(".faq").forEach((d) => (d.open = false));

  // 開閉で位置がずれるので、ハッシュ付きで開いたときは合わせ直す
  if (!tabs && location.hash) addEventListener("load", () => { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); });

  // 申込フォーム
  const form = $(".form");
  if (!form) return;
  form.noValidate = true;
  const type = $("#type"), dates = ["date1", "time1", "date2", "time2"].map((i) => $("#" + i));
  const wanted = new URLSearchParams(location.search).get("type");
  $$("option", type).forEach((o) => { if (o.dataset.id === wanted) type.value = o.value; });

  const messages = {
    name: "お名前を入力してください。", grade: "お子さまの学年を選択してください。", email: "メールアドレスを入力してください。",
    type: "ご希望の種別を選択してください。", date1: "第1候補の日を選択してください。", time1: "第1候補の時間を選択してください。",
    date2: "第2候補の日を選択してください。", time2: "第2候補の時間を選択してください。",
    consent: "送信するには、個人情報の取扱いへの同意が必要です。",
  };
  const fields = Object.keys(messages).map((i) => $("#" + i));
  const check = (el) => {
    let msg = "";
    if (el.id === "consent") msg = el.checked ? "" : messages.consent;
    else if (el.required && (!el.value.trim() || el.validity.badInput)) msg = messages[el.id];
    else if (el.id === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim())) msg = "メールアドレスの形式が正しくありません。";
    const out = $("#" + el.id + "-error");
    out.hidden = !msg;
    out.textContent = msg;
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    if (msg) el.setAttribute("aria-describedby", out.id); else el.removeAttribute("aria-describedby");
    return !msg;
  };
  // 希望日時は、体験授業と教室見学のときだけ必須
  const syncDates = () => {
    const id = type.selectedOptions[0].dataset.id, need = id !== "material" && id !== "other";
    dates.forEach((el) => {
      el.required = need;
      const tag = $(`label[for="${el.id}"] span`);
      tag.textContent = need ? "必須" : "任意";
      tag.className = need ? "req" : "opt";
      if (!need) check(el);
    });
  };
  type.addEventListener("change", syncDates);
  syncDates();
  fields.forEach((el) => el.addEventListener("change", () => { if (el.getAttribute("aria-invalid") === "true") check(el); }));

  // 全角で入力されたメールと電話番号は半角に直す
  ["email", "tel"].forEach((i) => { const el = $("#" + i); el.addEventListener("change", () => { el.value = el.value.normalize("NFKC").trim(); }); });

  const button = $(".submit"), label = button.textContent;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const bad = fields.filter((el) => !check(el));
    if (bad.length) {
      bad[0].closest(".field").scrollIntoView({ block: "start" });
      bad[0].focus({ preventScroll: true });
      return;
    }
    button.disabled = true;
    button.textContent = "送信中";
    const data = Object.fromEntries(new FormData(form));
    try {
      // 送信先のキーが空のときは、どこにも送らず完了表示を出す（試作用）
      if (data.access_key) {
        const res = await fetch(form.action, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(data) });
        if (!(await res.json()).success) throw new Error("send");
      }
      form.hidden = true;
      const done = $(".done");
      done.hidden = false;
      done.focus();
    } catch {
      button.disabled = false;
      button.textContent = label;
      const err = $(".form-error");
      err.hidden = false;
      err.textContent = "送信できませんでした。時間をおいて、もう一度お試しください。入力内容は残っています。";
    }
  });
})();
