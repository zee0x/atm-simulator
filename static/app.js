/* ATM Simulator — plain JavaScript front end.
 * Every business rule is enforced by the server; the checks here only give instant feedback. */
(() => {
  "use strict";

  const MIN = 50; // TL
  const MAX = 500; // TL
  const STEP = 50; // the dispenser holds 50, 100 and 200 TL notes
  const QUICK = [50, 100, 200, 300, 500];
  const NOTE_IMG = (n) => `/static/images/banknote-${n}tl-specimen.jpg`;
  const RULES_HTML = '<p class="rules">Minimum 50 ₺ — Maximum 500 ₺ per withdrawal<br><span>Multiples of 50 ₺ only · notes: 50, 100 and 200 ₺</span></p>';
  const DEFAULT_PIN = "1234";
  const WARN_AT = 30; // seconds before timeout to ask "Are you still there?"
  const TOUCH_EVERY = 20000; // ms between server keep-alive calls while the user is active

  const $ = (sel) => document.querySelector(sel);
  const screenEl = $("#screen");
  const demoCard = $("#demo-card");
  const cardHolder = $("#card-holder");
  const slotCard = $("#slot-card");
  const cardTrack = $("#card-track");
  const slotLight = $("#slot-light");
  const slotPointer = $("#slot-pointer");
  const insertHint = $("#insert-hint");
  const cashEl = $("#cash");
  const cashLight = $("#cash-light");
  const receiptEl = $("#receipt");
  const pinInput = $("#custom-pin");
  const pinSave = $("#pin-save");
  const pinMsg = $("#pin-form-msg");
  const sideBtns = [...document.querySelectorAll(".side-btn")];

  const state = {
    token: null,
    cardIn: false,
    authed: false,
    busy: false,
    input: null, // "pin" | "amount" | null
    buffer: "",
    options: {},
    timeout: 120,
    lastActivity: 0,
    lastTouch: 0,
    timerId: null,
    warned: false,
    account: null,
    lastWithdrawal: null,
    onCashTaken: null,
  };

  // Turkish lira: "2,000.00 ₺" for balances, "350 ₺" for whole amounts.
  const money = (n) => `${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
  const lira = (n) => `${Number(n).toLocaleString("en-US")} ₺`;
  const notesText = (notes) => notes.map((x) => `${x.note} ₺ × ${x.count}`).join(" · ");
  /** Same split as the server (app/db.py): large = largest notes first; mixed = no 200s, two 50s. */
  function breakdown(amount, mode = "large") {
    const counts = {};
    let rest = amount;
    let notes = [200, 100, 50];
    if (mode === "mixed") {
      if (rest >= 100) { counts[50] = 2; rest -= 100; }
      notes = [100, 50];
    }
    for (const n of notes) {
      const c = Math.floor(rest / n);
      if (c) { counts[n] = (counts[n] || 0) + c; rest -= c * n; }
    }
    return [200, 100, 50].filter((n) => counts[n]).map((n) => ({ note: n, count: counts[n] }));
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => sleep(reducedMotion ? Math.min(ms, 150) : ms);

  /* ------------------------------------------------------------------ sound */
  const sound = {
    ctx: null,
    muted: localStorage.getItem("atm_muted") === "1",
    tone(freq, dur = 0.07, when = 0, type = "square", vol = 0.05) {
      if (this.muted) return;
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        const t = this.ctx.currentTime + when;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch (_) { /* audio not available */ }
    },
    key() { this.tone(1250, 0.06); },
    ok() { this.tone(880, 0.09, 0, "sine", 0.08); this.tone(1320, 0.14, 0.1, "sine", 0.08); },
    error() { this.tone(330, 0.16, 0, "square", 0.05); this.tone(250, 0.22, 0.2, "square", 0.05); },
    motor() { for (let i = 0; i < 6; i++) this.tone(140 + i * 8, 0.09, i * 0.1, "sawtooth", 0.025); },
    alert() { this.tone(988, 0.12, 0, "sine", 0.07); this.tone(988, 0.12, 0.25, "sine", 0.07); },
  };
  const muteBtn = $("#mute-btn");
  function renderMute() {
    $("#mute-icon").textContent = sound.muted ? "🔇" : "🔊";
    $("#mute-label").textContent = sound.muted ? "Unmute sounds" : "Mute sounds";
    muteBtn.title = sound.muted ? "Unmute sounds" : "Mute sounds";
    muteBtn.setAttribute("aria-pressed", String(sound.muted));
  }
  muteBtn.addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem("atm_muted", sound.muted ? "1" : "0");
    renderMute();
    sound.key();
  });
  renderMute();

  /* --------------------------------------------------------------- demo PIN */
  const getPin = () => localStorage.getItem("atm_demo_pin") || DEFAULT_PIN;
  function showPin() {
    $("#bar-pin").textContent = getPin();
    $("#note-pin").textContent = getPin();
  }
  $("#pin-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (state.cardIn) return;
    const value = pinInput.value.trim();
    if (!/^\d{4}$/.test(value)) {
      pinMsg.className = "form-msg err";
      pinMsg.textContent = "Your PIN must be exactly 4 digits (0–9). Please try again.";
      sound.error();
      pinInput.focus();
      return;
    }
    localStorage.setItem("atm_demo_pin", value);
    showPin();
    pinInput.value = "";
    pinMsg.className = "form-msg ok";
    pinMsg.textContent = `Saved. Your PIN is now ${value} — insert the card to use it.`;
    sound.ok();
  });
  pinInput.addEventListener("input", () => {
    pinInput.value = pinInput.value.replace(/\D/g, "").slice(0, 4);
    pinMsg.textContent = "";
  });
  showPin();

  /* -------------------------------------------------------------------- API */
  async function api(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (state.token) headers["X-Session-Token"] = state.token;
    try {
      const res = await fetch(path, {
        method, headers, credentials: "same-origin",
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    } catch (_) {
      return { status: 0, data: { error: "network", message: "The ATM cannot reach the bank right now. Please take your card and try again." } };
    }
  }
  const isSessionLoss = (r) => r.status === 401 && ["session_expired", "no_session"].includes(r.data.error);

  /* -------------------------------------------------------------- rendering */
  /**
   * Render one ATM screen.
   * opts: { title, body (html), layout: full|top|center, options: {L1..R4: {label, action, kind}}, input }
   */
  function render({ title, body = "", layout = "full", options = {}, input = null, timer = state.cardIn }) {
    state.options = options;
    state.input = input;
    let html = `<div class="scr-head"><h1 class="scr-title">${esc(title)}</h1>${timer ? '<span class="timer" id="timer" aria-label="Time left in session"></span>' : ""}</div>`;
    if (layout === "history") html += body;
    else html += `<div class="scr-body body-${layout}">${body}</div>`;
    for (const [slot, opt] of Object.entries(options)) {
      const side = slot[0];
      const row = slot[1];
      html += `<button type="button" class="opt opt--${side} opt-row-${row}${opt.kind ? " opt--" + opt.kind : ""}" data-slot="${slot}">${esc(opt.label)}</button>`;
    }
    screenEl.innerHTML = html;
    for (const btn of sideBtns) {
      const opt = options[btn.dataset.slot];
      btn.classList.toggle("is-live", Boolean(opt));
      btn.setAttribute("aria-label", opt ? opt.label : "Screen button (not used on this screen)");
      btn.disabled = !opt;
    }
    updateTimer();
  }

  function pressOption(slot) {
    const opt = state.options[slot];
    if (!opt || state.busy) return;
    activity();
    sound.key();
    const scrBtn = screenEl.querySelector(`.opt[data-slot="${slot}"]`);
    const sideBtn = sideBtns.find((b) => b.dataset.slot === slot);
    [scrBtn, sideBtn].forEach((el) => el && el.classList.add("is-pressed"));
    setTimeout(() => [scrBtn, sideBtn].forEach((el) => el && el.classList.remove("is-pressed")), 140);
    opt.action();
  }
  sideBtns.forEach((b) => b.addEventListener("click", () => pressOption(b.dataset.slot)));
  screenEl.addEventListener("click", (e) => {
    const opt = e.target.closest(".opt");
    if (opt) pressOption(opt.dataset.slot);
    if (e.target.closest("[data-continue]")) continueSession();
  });

  /* ---------------------------------------------------------------- screens */
  function welcomeScreen(note) {
    render({
      title: "Welcome to Demo Bank",
      timer: false,
      body: `
        <div class="welcome-card" aria-hidden="true"></div>
        <p class="scr-text"><strong>Please insert your card to begin.</strong></p>
        <p class="scr-sub">Click the demo card next to the machine. Your PIN is shown on the yellow note.</p>
        ${note ? `<p class="msg msg-info">${esc(note)}</p>` : ""}`,
    });
  }

  function pinScreen(message, kind = "error") {
    state.buffer = "";
    render({
      title: "Enter your PIN",
      input: "pin",
      body: `
        <div class="pin-boxes" id="pin-boxes" aria-label="PIN digits entered"></div>
        ${message ? `<p class="msg msg-${kind} ${kind === "error" ? "shake" : ""}" role="alert">${esc(message)}</p>` : ""}
        <p class="scr-sub">Type your 4-digit PIN on the keypad or keyboard, then press <strong>ENTER</strong>.<br>
        <strong>CLEAR</strong> erases the digits · <strong>CANCEL</strong> returns your card.</p>`,
      options: { R4: { label: "Cancel — return card", kind: "danger", action: () => cancel() } },
    });
    drawPin();
  }
  function drawPin() {
    const boxes = $("#pin-boxes");
    if (!boxes) return;
    boxes.innerHTML = [0, 1, 2, 3].map((i) => {
      const filled = i < state.buffer.length;
      const next = i === state.buffer.length;
      return `<span class="pin-box${filled ? " is-filled" : ""}${next ? " is-next" : ""}">${filled ? "●" : ""}</span>`;
    }).join("");
    boxes.setAttribute("aria-label", `${state.buffer.length} of 4 PIN digits entered`);
  }

  function menuScreen(message) {
    render({
      title: "Main menu",
      layout: "center",
      body: `<p class="scr-text">Please select a transaction.</p>
             <p class="scr-sub">Press the button next to your choice.</p>
             ${message ? `<p class="msg msg-success">${esc(message)}</p>` : ""}`,
      options: {
        L1: { label: "Balance Inquiry", action: balanceScreen },
        L2: { label: "Withdraw Cash", action: () => withdrawScreen() },
        R1: { label: "Transaction History", action: historyScreen },
        R4: { label: "Exit — take card", kind: "danger", action: () => exitSession() },
      },
    });
  }

  async function loadAccount() {
    const r = await api("GET", "/api/account");
    if (r.status === 200) {
      state.account = r.data;
      state.lastTouch = Date.now();
      return r.data;
    }
    handleFailure(r);
    return null;
  }

  async function balanceScreen() {
    loadingScreen("Checking your balance…");
    const acc = await loadAccount();
    if (!acc) return;
    render({
      title: "Balance Inquiry",
      layout: "top",
      body: `<p class="scr-sub">Available balance on card •••• ${esc(acc.card_last4)}</p>
             <p class="scr-big">${money(acc.balance_tl)}</p>
             <p class="scr-sub">You can withdraw 50–500 ₺ per transaction, in multiples of 50 ₺.</p>`,
      options: {
        L4: { label: "Withdraw Cash", action: () => withdrawScreen() },
        R4: { label: "Main menu", action: () => menuScreen() },
      },
    });
  }

  async function historyScreen() {
    loadingScreen("Loading your transactions…");
    const acc = await loadAccount();
    if (!acc) return;
    const rows = acc.transactions.map((t, i) => {
      const d = new Date(t.timestamp * 1000);
      const when = d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
      const out = t.type === "Withdrawal";
      const isNew = state.lastWithdrawal && i === 0 && Math.abs(t.timestamp - state.lastWithdrawal) < 2;
      const notes = t.notes && t.notes.length ? `<small class="notes-line">${esc(notesText(t.notes))}</small>` : "";
      return `<tr${isNew ? ' class="is-new"' : ""}><td>${esc(when)}</td><td>${esc(t.type)}${notes}</td>
              <td class="num ${out ? "neg" : "pos"}">${out ? "−" : "+"}${money(t.amount_tl)}</td>
              <td class="num">${money(t.balance_after_tl)}</td></tr>`;
    }).join("");
    render({
      title: "Transaction History",
      layout: "history",
      body: `<div class="history-wrap" tabindex="0" aria-label="Transactions, newest first">
        <table class="history">
          <caption class="sr-only">Transaction history, newest first</caption>
          <thead><tr><th>Date / time</th><th>Type</th><th class="num">Amount</th><th class="num">Balance after</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No transactions yet.</td></tr>'}</tbody>
        </table></div>`,
      options: {
        L4: { label: "Withdraw Cash", action: () => withdrawScreen() },
        R4: { label: "Main menu", action: () => menuScreen() },
      },
    });
  }

  function amountOption(amount) {
    return { label: lira(amount), action: () => submitWithdrawal(amount) };
  }

  async function withdrawScreen(message) {
    if (!state.account) {
      loadingScreen("One moment…");
      if (!(await loadAccount())) return;
    }
    render({
      title: "Withdraw Cash",
      layout: "center",
      body: `${RULES_HTML}
             <p class="scr-sub">Balance: <strong>${money(state.account.balance_tl)}</strong></p>
             ${message ? `<p class="msg msg-error shake" role="alert">${esc(message)}</p>` : '<p class="scr-sub">Choose an amount.</p>'}`,
      options: {
        L1: amountOption(QUICK[0]), L2: amountOption(QUICK[1]), L3: amountOption(QUICK[2]),
        R1: amountOption(QUICK[3]), R2: amountOption(QUICK[4]),
        R3: { label: "Other amount", action: () => otherAmountScreen() },
        L4: { label: "Main menu", action: () => menuScreen() },
        R4: { label: "Exit — take card", kind: "danger", action: () => exitSession() },
      },
    });
  }

  function otherAmountScreen(message) {
    state.buffer = "";
    render({
      title: "Enter amount",
      input: "amount",
      layout: "top",
      body: `${RULES_HTML}
             <div class="amount-display" id="amount-display" aria-live="polite"></div>
             ${message ? `<p class="msg msg-error shake" role="alert">${esc(message)}</p>` : '<p class="scr-sub">Type a multiple of 50 ₺, then press <strong>ENTER</strong>. <strong>CLEAR</strong> erases it.</p>'}`,
      options: {
        L4: { label: "Back", action: () => withdrawScreen() },
        R4: { label: "Confirm amount", kind: "ok", action: () => submitAmount() },
      },
    });
    drawAmount();
  }
  function drawAmount() {
    const el = $("#amount-display");
    if (el) el.innerHTML = `${esc(state.buffer || "")}<span class="caret"></span> ₺`;
  }

  function loadingScreen(text) {
    render({ title: "Please wait", body: `<div class="spinner" aria-hidden="true"></div><p class="scr-text">${esc(text)}</p>` });
  }

  function messageScreen(title, text, kind = "info", sub = "") {
    render({
      title,
      body: `<p class="msg msg-${kind}" role="alert">${esc(text)}</p>${sub ? `<p class="scr-sub">${sub}</p>` : ""}`,
    });
  }

  /* ------------------------------------------------------------------- flow */
  async function insertCard() {
    if (state.cardIn || state.busy) return;
    state.busy = true;
    sound.key();
    setCardControls(true);
    const pin = getPin();
    const request = api("POST", "/api/card", pin !== DEFAULT_PIN ? { new_pin: pin } : {});
    await animateInsert();
    const r = await request;
    state.busy = false;
    if (r.status !== 200) {
      sound.error();
      messageScreen("Card not accepted", r.data.message || "Something went wrong.", "error", "Please take your card and try again.");
      await wait(2200);
      await ejectCard();
      return;
    }
    state.token = r.data.session_token;
    state.timeout = r.data.timeout_seconds || 120;
    state.authed = false;
    state.account = null;
    state.lastWithdrawal = null;
    startTimer();
    pinScreen();
    if (window.innerWidth < 1100) screenEl.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function submitPin() {
    if (state.buffer.length !== 4) {
      sound.error();
      pinScreen("Please enter all 4 digits of your PIN, then press ENTER.");
      return;
    }
    const pin = state.buffer;
    state.buffer = "";
    drawPin();
    state.busy = true;
    const r = await api("POST", "/api/verify-pin", { pin });
    state.busy = false;
    if (r.status === 200) {
      state.authed = true;
      state.lastTouch = Date.now();
      sound.ok();
      menuScreen("PIN accepted. Welcome!");
      return;
    }
    if (r.status === 401 && r.data.error === "incorrect_pin") {
      sound.error();
      pinScreen(`${r.data.message}. Please try again.`);
      return;
    }
    if (r.status === 403 && r.data.error === "pin_limit_reached") {
      sound.error();
      stopTimer();
      messageScreen("Card ejected", r.data.message, "error", "For your security the card has been returned. Please take it and try again later.");
      await wait(2800);
      await finishSession("PIN limit reached — please take your card.");
      return;
    }
    if (r.status === 400) {
      sound.error();
      pinScreen(r.data.message);
      return;
    }
    handleFailure(r);
  }

  function submitAmount() {
    if (!state.buffer) {
      sound.error();
      otherAmountScreen("Please type an amount first, for example 150.");
      return;
    }
    submitWithdrawal(parseInt(state.buffer, 10), true);
  }

  function submitWithdrawal(amount, fromOther = false) {
    const retry = (msg) => { sound.error(); fromOther ? otherAmountScreen(msg) : withdrawScreen(msg); };
    // Instant client-side feedback; the server checks the same rules again.
    if (amount > MAX) return retry("Maximum withdrawal is 500 TL. Please enter an amount of 500 TL or less.");
    if (amount < MIN) return retry("Minimum withdrawal is 50 TL. Please choose 50 TL or more.");
    if (amount % STEP) return retry("This ATM dispenses 50, 100 and 200 TL notes only. Please enter a multiple of 50.");
    if (state.account && amount > state.account.balance_tl) {
      return retry(`Insufficient funds. Your balance is ${money(state.account.balance_tl)}. Please choose a smaller amount.`);
    }
    const large = breakdown(amount, "large");
    const mixed = breakdown(amount, "mixed");
    if (notesText(large) === notesText(mixed)) return withdraw(amount, "large", fromOther);
    noteChoiceScreen(amount, large, mixed, fromOther);
  }

  function noteChoiceScreen(amount, large, mixed, fromOther) {
    const preview = (notes) => notes.map((x) =>
      `<span class="note-chip"><img src="${NOTE_IMG(x.note)}" alt="">${x.note} ₺ × ${x.count}</span>`).join("");
    render({
      title: `${lira(amount)} — choose your notes`,
      layout: "mid",
      body: `<div class="note-options">
               <div class="note-option"><strong>◀ Large notes</strong><div>${preview(large)}</div></div>
               <div class="note-option"><strong>Mixed notes ▶</strong><div>${preview(mixed)}</div></div>
             </div>`,
      options: {
        L1: { label: "Back", action: () => (fromOther ? otherAmountScreen() : withdrawScreen()) },
        R1: { label: "Exit — take card", kind: "danger", action: () => exitSession() },
        L4: { label: "Large notes", kind: "ok", action: () => withdraw(amount, "large", fromOther) },
        R4: { label: "Mixed notes", kind: "ok", action: () => withdraw(amount, "mixed", fromOther) },
      },
    });
  }

  async function withdraw(amount, mode, fromOther) {
    const retry = (msg) => { sound.error(); fromOther ? otherAmountScreen(msg) : withdrawScreen(msg); };
    loadingScreen(`Processing your withdrawal of ${lira(amount)}…`);
    state.busy = true;
    const r = await api("POST", "/api/withdraw", { amount_tl: amount, notes: mode });
    state.busy = false;
    if (r.status === 400) {
      if (typeof r.data.balance_tl === "number" && state.account) state.account.balance_tl = r.data.balance_tl;
      return retry(`${r.data.message} Please try again.`);
    }
    if (r.status !== 200) return handleFailure(r);
    state.account.balance_tl = r.data.balance_tl;
    state.lastWithdrawal = r.data.timestamp;
    await dispense(r.data);
  }

  async function dispense({ amount_tl: amount, balance_tl: balance, notes, timestamp }) {
    state.busy = true;
    const sequence = notes.flatMap((x) => Array(x.count).fill(x.note)); // largest notes first
    const progress = () => `<p class="scr-text">Dispensing <strong>${lira(amount)}</strong></p>
      <p class="notes-summary">${esc(notesText(notes))}</p>`;
    render({ title: "Dispensing cash", body: `<div class="spinner" aria-hidden="true"></div>${progress()}
      <p class="scr-sub" id="note-count">Counting your notes…</p>` });
    sound.motor();
    cashEl.classList.remove("is-taken", "is-ready");
    cashEl.querySelectorAll(".note").forEach((n) => n.remove());
    await wait(900);
    for (let i = 0; i < sequence.length; i++) {
      const note = document.createElement("span");
      note.className = "note";
      note.style.backgroundImage = `url(${NOTE_IMG(sequence[i])})`;
      const offset = (i - (sequence.length - 1) / 2) * 7;
      const tilt = ((i % 3) - 1) * 1.6;
      note.style.setProperty("--x", `${offset}px`);
      note.style.setProperty("--y", `${i * 2}px`);
      note.style.setProperty("--r", `${tilt}deg`);
      cashEl.insertBefore(note, cashEl.querySelector(".cash__tag"));
      note.animate(
        [{ transform: `translate(calc(-50% + ${offset}px), -115%) rotate(0deg)` },
         { transform: `translate(calc(-50% + ${offset}px), ${i * 2}px) rotate(${tilt}deg)` }],
        { duration: reducedMotion ? 1 : 520, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      sound.tone(620 + (i % 2) * 90, 0.05, 0, "square", 0.035);
      const counter = $("#note-count");
      if (counter) counter.textContent = `Note ${i + 1} of ${sequence.length}: ${sequence[i]} ₺`;
      await wait(430);
    }
    await wait(350);
    printReceipt(amount, balance, timestamp, notes);
    cashEl.classList.add("is-ready");
    cashEl.tabIndex = 0;
    cashEl.setAttribute("aria-label", `Your cash: ${notesText(notes)}. Click to take it.`);
    cashLight.classList.add("is-blinking");
    sound.alert();
    render({
      title: "Please take your cash",
      body: `<p class="msg msg-success">${lira(amount)} withdrawn successfully. New balance: ${money(balance)}.</p>
             <p class="notes-summary">${esc(notesText(notes))}</p>
             <p class="scr-text"><strong>Please take your cash</strong> from the dispenser below.</p>
             <div class="big-arrow" aria-hidden="true">⬇</div>`,
    });
    state.busy = false;
    state.onCashTaken = async () => {
      state.onCashTaken = null;
      cashEl.classList.add("is-taken");
      cashEl.classList.remove("is-ready");
      cashEl.tabIndex = -1;
      cashLight.classList.remove("is-blinking");
      sound.ok();
      await wait(650);
      cashEl.querySelectorAll(".note").forEach((n) => n.remove());
      cashEl.classList.remove("is-taken");
      await finishSession("Thank you for using Demo Bank. Your receipt is in the receipt slot.");
    };
    setTimeout(() => cashEl.focus({ preventScroll: true }), 400);
  }

  function printReceipt(amount, balance, timestamp, notes) {
    const d = new Date(timestamp * 1000);
    const line = "-".repeat(24);
    const row = (label, value) => label + value.padStart(24 - label.length);
    receiptEl.textContent = [
      "      DEMO BANK ATM", line,
      d.toLocaleDateString("en-GB"), d.toLocaleTimeString("en-GB"),
      row("CARD", "**** 7421"), row("WITHDRAWAL", `${amount.toFixed(2)} TL`),
      ...notes.map((x) => row(`  ${x.note} TL x ${x.count}`, `${(x.note * x.count).toFixed(2)}`)),
      row("BALANCE", `${balance.toFixed(2)} TL`), line, "       THANK YOU",
    ].join("\n");
    receiptEl.classList.add("is-out");
  }

  async function finishSession(message) {
    stopTimer();
    state.busy = true;
    render({
      title: "Please take your card",
      timer: false,
      body: `<p class="scr-text"><strong>Please take your card.</strong></p>
             <p class="scr-sub">${esc(message)}</p>`,
    });
    await ejectCard();
    state.busy = false;
  }

  function exitSession() { finishSession("Thank you for banking with Demo Bank. Goodbye!"); }
  function cancel() {
    if (!state.cardIn || state.busy) return;
    finishSession("Transaction cancelled. No changes were made to your account.");
  }

  async function sessionEnded() {
    if (!state.cardIn) return;
    stopTimer();
    state.busy = true;
    sound.error();
    retractCash();
    messageScreen("Session ended", "Your session has ended because of inactivity.", "error", "Your card is being returned. Please take it.");
    await wait(2200);
    await finishSession("Your session has ended. Insert the card again to start a new session.");
  }

  function handleFailure(r) {
    if (isSessionLoss(r)) return sessionEnded();
    sound.error();
    stopTimer();
    messageScreen("Service problem", r.data.message || "Something went wrong.", "error", "Your card will be returned. Please try again.");
    setTimeout(() => finishSession("Sorry for the inconvenience. Please try again."), 2400);
  }

  function retractCash() {
    if (cashEl.querySelector(".note")) {
      cashEl.querySelectorAll(".note").forEach((n) => n.remove());
      cashEl.classList.remove("is-ready", "is-taken");
      cashLight.classList.remove("is-blinking");
      state.onCashTaken = null;
    }
  }

  /* ------------------------------------------------------- card animations */
  function setCardControls(inMachine) {
    demoCard.disabled = inMachine;
    insertHint.hidden = inMachine;
    slotPointer.hidden = inMachine;
    pinInput.disabled = inMachine;
    pinSave.disabled = inMachine;
    slotLight.classList.toggle("is-blinking", !inMachine);
    slotLight.classList.toggle("is-on", inMachine);
  }

  function flightKeyframes(reverse) {
    const from = demoCard.getBoundingClientRect();
    const to = cardTrack.getBoundingClientRect();
    const scale = to.width / from.height; // card turns 90° to enter the slot
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const frames = [
      { transform: "translate(0, 0) rotate(0deg) scale(1)" },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.4 - 40}px) rotate(45deg) scale(${(1 + scale) / 2})`, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) rotate(90deg) scale(${scale})` },
    ];
    return { rect: from, frames: reverse ? frames.reverse() : frames };
  }

  function makeFlyer(rect) {
    const flyer = demoCard.cloneNode(true);
    flyer.removeAttribute("id");
    flyer.classList.add("flying-card");
    flyer.setAttribute("aria-hidden", "true");
    flyer.tabIndex = -1;
    Object.assign(flyer.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    document.body.appendChild(flyer);
    return flyer;
  }

  const H = () => cardTrack.getBoundingClientRect().height;
  const STUB = 12;

  async function animateInsert() {
    const { rect, frames } = flightKeyframes(false);
    const flyer = makeFlyer(rect);
    cardHolder.classList.add("is-empty");
    await flyer.animate(frames, { duration: reducedMotion ? 1 : 900, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" }).finished;
    slotCard.style.visibility = "visible";
    slotCard.style.transform = "translateY(0)";
    flyer.remove();
    sound.motor();
    await slotCard.animate(
      [{ transform: "translateY(0)" }, { transform: `translateY(-${H() - STUB}px)` }],
      { duration: reducedMotion ? 1 : 900, easing: "cubic-bezier(.6,0,.4,1)", fill: "forwards" },
    ).finished;
    slotCard.style.transform = `translateY(-${H() - STUB}px)`;
    state.cardIn = true;
  }

  async function ejectCard() {
    sound.motor();
    retractCash();
    const anims = slotCard.getAnimations();
    slotCard.style.visibility = "visible";
    await slotCard.animate(
      [{ transform: `translateY(-${H() - STUB}px)` }, { transform: "translateY(0)" }],
      { duration: reducedMotion ? 1 : 900, easing: "cubic-bezier(.6,0,.4,1)", fill: "forwards" },
    ).finished;
    anims.forEach((a) => a.cancel());
    await wait(350);
    const { rect, frames } = flightKeyframes(true);
    const flyer = makeFlyer(rect);
    slotCard.getAnimations().forEach((a) => a.cancel());
    slotCard.style.visibility = "hidden";
    slotCard.style.transform = "";
    await flyer.animate(frames, { duration: reducedMotion ? 1 : 800, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" }).finished;
    cardHolder.classList.remove("is-empty");
    flyer.remove();
    receiptEl.classList.remove("is-out");
    state.cardIn = false;
    state.authed = false;
    state.token = null;
    state.account = null;
    state.input = null;
    setCardControls(false);
    welcomeScreen();
  }

  demoCard.addEventListener("click", insertCard);
  insertHint.addEventListener("click", insertCard);
  cashEl.addEventListener("click", () => state.onCashTaken && state.onCashTaken());

  /* -------------------------------------------------------------- keypad */
  function handleKey(key) {
    if (!state.cardIn || state.busy) return;
    activity();
    if (key === "cancel") { sound.key(); return cancel(); }
    if (!state.input) { sound.key(); if (key === "enter" && state.options.R4) pressOption("R4"); return; }
    sound.key();
    if (/^\d$/.test(key)) {
      const limit = 4; // PIN digits / up to 9,999 TL so the user sees the 500 TL rule message
      if (state.buffer.length < limit && !(state.input === "amount" && state.buffer === "" && key === "0")) state.buffer += key;
    } else if (key === "clear") {
      state.buffer = "";
    } else if (key === "back") {
      state.buffer = state.buffer.slice(0, -1);
    } else if (key === "enter") {
      return state.input === "pin" ? submitPin() : submitAmount();
    }
    state.input === "pin" ? drawPin() : drawAmount();
  }

  function flash(key) {
    const el = document.querySelector(`.key[data-key="${key}"]`);
    if (!el) return;
    el.classList.add("is-pressed");
    setTimeout(() => el.classList.remove("is-pressed"), 120);
  }

  document.querySelectorAll(".key[data-key]").forEach((el) => {
    el.addEventListener("click", () => handleKey(el.dataset.key));
  });

  document.addEventListener("keydown", (e) => {
    if (e.target === pinInput || e.altKey || e.ctrlKey || e.metaKey) return;
    if (state.warned) { activity(); }
    let key = null;
    if (/^\d$/.test(e.key)) key = e.key;
    else if (e.key === "Enter") key = "enter";
    else if (e.key === "Escape") key = "cancel";
    else if (e.key === "Delete") key = "clear";
    else if (e.key === "Backspace") key = "back";
    if (!key) return;
    // Let Enter/Space activate focused buttons normally, except on input screens.
    if (key === "enter" && !state.input && document.activeElement && document.activeElement.tagName === "BUTTON") return;
    e.preventDefault();
    if (!state.cardIn) {
      if (key === "enter" && document.activeElement === document.body) insertCard();
      return;
    }
    flash(key === "back" ? "clear" : key);
    handleKey(key);
  });

  /* ------------------------------------------------------- session timeout */
  function startTimer() {
    stopTimer();
    state.lastActivity = Date.now();
    state.lastTouch = Date.now();
    state.warned = false;
    state.timerId = setInterval(tick, 250);
  }
  function stopTimer() {
    clearInterval(state.timerId);
    state.timerId = null;
    state.warned = false;
    hideWarning();
  }
  const remaining = () => Math.max(0, Math.ceil(state.timeout - (Date.now() - state.lastActivity) / 1000));

  function activity() {
    if (!state.timerId) return;
    state.lastActivity = Date.now();
    if (state.warned) { state.warned = false; hideWarning(); }
    // Keep the server session alive too (it expires after the same inactivity period).
    if (state.authed && Date.now() - state.lastTouch > TOUCH_EVERY && !state.busy) {
      state.lastTouch = Date.now();
      api("GET", "/api/account").then((r) => { if (r.status === 200) state.account = r.data; else if (isSessionLoss(r)) sessionEnded(); });
    }
    updateTimer();
  }

  function continueSession() {
    sound.key();
    state.lastTouch = 0;
    activity();
  }

  function tick() {
    const left = remaining();
    updateTimer();
    if (left <= WARN_AT && !state.warned && !state.busy) {
      state.warned = true;
      showWarning();
    }
    if (state.warned) {
      const s = $("#warn-seconds");
      if (s) s.textContent = left;
    }
    if (left <= 0) sessionEnded();
  }

  function updateTimer() {
    const el = $("#timer");
    if (!el) return;
    if (!state.timerId) { el.remove(); return; }
    const left = remaining();
    el.textContent = `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    el.classList.toggle("is-warn", left <= WARN_AT);
  }

  function showWarning() {
    sound.alert();
    hideWarning();
    const overlay = document.createElement("div");
    overlay.className = "scr-overlay";
    overlay.id = "warn-overlay";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-labelledby", "warn-title");
    overlay.innerHTML = `<div class="scr-dialog">
      <h2 id="warn-title">Are you still there?</h2>
      <p>Your session will end in <strong id="warn-seconds">${remaining()}</strong> seconds and your card will be returned.</p>
      <button type="button" data-continue>Continue</button></div>`;
    screenEl.appendChild(overlay);
    overlay.querySelector("button").focus({ preventScroll: true });
  }
  function hideWarning() {
    const o = $("#warn-overlay");
    if (o) o.remove();
  }

  // Any click inside the machine or keypad counts as activity.
  $(".atm").addEventListener("pointerdown", () => { if (state.warned) return; activity(); });

  /* ---------------------------------------------------------------- startup */
  setCardControls(false);
  welcomeScreen();
  fetch("/health").then((r) => r.json()).then((h) => {
    const who = [h.student, h.student_id].filter(Boolean).join(" · ");
    if (who) $("#student-line").textContent = `Student: ${who}`;
  }).catch(() => {});
})();
