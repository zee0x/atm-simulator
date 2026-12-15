/* ATM Simulator — plain JavaScript front end.
 * Every business rule is enforced by the server; the checks here only give instant feedback. */
(() => {
  "use strict";

  const MIN = 50; // TL
  const MAX = 500; // TL
  const STEP = 50; // the dispenser holds 50, 100 and 200 TL notes
  const QUICK = [50, 100, 200, 300, 500];
  const NOTE_IMG = (n) => `/static/images/banknote-${n}tl-specimen.jpg`;
  const DEFAULT_PIN = "1234";

  /* ------------------------------------------------------ language (EN / TR) */
  // Strings marked "html" in their use are inserted as HTML; their {placeholders} are escaped first.
  const I18N = {
    en: {
      bar_pin: "Demo card PIN:", bar_or: "— or set your own PIN", bar_label: "Set your own PIN",
      bar_placeholder: "4 digits", bar_save: "Save",
      pin_form_bad: "Your PIN must be exactly 4 digits (0–9). Please try again.",
      pin_form_ok: "Saved. Your PIN is now {pin} — insert the card to use it.",
      mute: "Mute sounds", unmute: "Unmute sounds",
      hint_insert: "Click here to insert your card", card_in_machine: "Your card is in the machine",
      card_aria: "Demo bank card ending 7421. Click to insert it into the ATM.",
      sign_24h: "24h ATM", key_cancel: "CANCEL", key_clear: "CLEAR", key_enter: "ENTER",
      slot_insert: "Insert card", label_card: "CARD", label_receipt: "RECEIPT", label_cash: "CASH",
      receipt_save: "⤓ Save receipt", receipt_aria: "Your receipt. Click to save it as an image.",
      cash_tag: "Click to take your cash", cash_aria: "Your cash: {notes}. Click to take it.",
      footer_keys: "Keyboard: digits · <kbd>Enter</kbd> · <kbd>Del</kbd>/<kbd>Backspace</kbd> · <kbd>Esc</kbd>",
      student: "Student",
      welcome: "Welcome to Demo Bank", welcome_text: "Please insert your card to begin.",
      welcome_sub: "Click the demo card next to the machine. Your PIN is shown on the yellow note.",
      pin_title: "Enter your PIN",
      pin_help: "Type your 4-digit PIN on the keypad or keyboard, then press <strong>ENTER</strong>.<br><strong>CLEAR</strong> erases the digits · <strong>CANCEL</strong> returns your card.",
      pin_all4: "Please enter all 4 digits of your PIN, then press ENTER.",
      opt_cancel_card: "Cancel — return card", opt_exit: "Exit — take card", opt_menu: "Main menu",
      opt_balance: "Balance Inquiry", opt_withdraw: "Withdraw Cash", opt_history: "Transaction History",
      opt_other: "Other amount", opt_back: "Back", opt_confirm: "Confirm amount",
      opt_large: "Large notes", opt_mixed: "Mixed notes",
      menu_title: "Main menu", menu_text: "Please select a transaction.", menu_sub: "Press the button next to your choice.",
      pin_ok: "PIN accepted. Welcome!",
      balance_title: "Balance Inquiry", balance_sub: "Available balance on card •••• {last4}",
      balance_rules: "You can withdraw 50–500 ₺ per transaction, in multiples of 50 ₺.",
      history_title: "Transaction History", h_when: "Date / time", h_type: "Type", h_amount: "Amount",
      h_after: "Balance after", h_none: "No transactions yet.", h_aria: "Transactions, newest first",
      type_Withdrawal: "Withdrawal", type_Deposit: "Deposit",
      withdraw_title: "Withdraw Cash", balance_label: "Balance:", choose_amount: "Choose an amount.",
      rules: 'Minimum 50 ₺ — Maximum 500 ₺ per withdrawal<br><span>Multiples of 50 ₺ only · notes: 50, 100 and 200 ₺</span>',
      amount_title: "Enter amount",
      amount_help: "Type a multiple of 50 ₺, then press <strong>ENTER</strong>. <strong>CLEAR</strong> erases it.",
      amount_first: "Please type an amount first, for example 150.",
      wait_title: "Please wait", wait_balance: "Checking your balance…", wait_history: "Loading your transactions…",
      wait_moment: "One moment…", wait_withdraw: "Processing your withdrawal of {amount}…",
      err_max: "Maximum withdrawal is 500 TL. Please enter an amount of 500 TL or less.",
      err_min: "Minimum withdrawal is 50 TL. Please choose 50 TL or more.",
      err_step: "This ATM dispenses 50, 100 and 200 TL notes only. Please enter a multiple of 50.",
      err_funds: "Insufficient funds. Your balance is {balance}. Please choose a smaller amount.",
      err_whole: "Please enter a whole TL amount, for example 150.",
      try_again: "Please try again.",
      notes_title: "{amount} — choose your notes",
      dispense_title: "Dispensing cash", dispensing: "Dispensing <strong>{amount}</strong>",
      counting: "Counting your notes… {n}", note_of: "Note {i} of {n}: {value} ₺",
      take_cash_title: "Please take your cash",
      withdrawn: "{amount} withdrawn successfully. New balance: {balance}.",
      take_cash: "<strong>Please take your cash</strong> from the dispenser below.",
      take_card_title: "Please take your card", take_card: "Please take your card.",
      bye_receipt: "Thank you for using Demo Bank. Your receipt is in the receipt slot — click it to save a copy.",
      bye: "Thank you for banking with Demo Bank. Goodbye!",
      cancelled: "Transaction cancelled. No changes were made to your account.",
      not_accepted: "Card not accepted", take_retry: "Please take your card and try again.",
      went_wrong: "Something went wrong.",
      wrong_pin: "Incorrect PIN — {n} {word} remaining. Please try again.",
      ejected_title: "Card ejected", pin_limit: "PIN limit reached — incorrect PIN entered 3 times. Card ejected.",
      ejected_sub: "For your security the card has been returned. Please take it and try again later.",
      ejected_bye: "PIN limit reached — please take your card.",
      pin_format: "Please enter all 4 digits of your PIN.",
      new_pin_format: "Your new PIN must be exactly 4 digits. Please try again.",
      ended_title: "Session ended", ended: "Your session has ended because of inactivity.",
      ended_sub: "Your card is being returned. Please take it.",
      ended_bye: "Your session has ended. Insert the card again to start a new session.",
      problem_title: "Service problem", problem_sub: "Your card will be returned. Please try again.",
      problem_bye: "Sorry for the inconvenience. Please try again.",
      server_error: "The bank's system had a problem. Please try again.",
      network: "The ATM cannot reach the bank right now. Please take your card and try again.",
      warn_title: "Are you still there?",
      warn_text: "Your session will end in <strong id=\"warn-seconds\">{s}</strong> seconds and your card will be returned.",
      warn_btn: "Continue", timer_aria: "Time left in session",
      unused_btn: "Screen button (not used on this screen)",
      r_date: "DATE", r_time: "TIME", r_txn: "TXN NO", r_card: "CARD", r_withdrawal: "WITHDRAWAL",
      r_balance: "BALANCE", r_notes: "NOTES", r_bye: "HAVE A NICE DAY", r_kept: "PLEASE KEEP THIS RECEIPT",
    },
    tr: {
      bar_pin: "Demo kart şifresi:", bar_or: "— veya kendi şifrenizi belirleyin", bar_label: "Kendi şifreniz",
      bar_placeholder: "4 hane", bar_save: "Kaydet",
      pin_form_bad: "Şifreniz tam 4 rakamdan (0–9) oluşmalıdır. Lütfen tekrar deneyiniz.",
      pin_form_ok: "Kaydedildi. Şifreniz artık {pin} — kullanmak için kartı takınız.",
      mute: "Sesi kapat", unmute: "Sesi aç",
      hint_insert: "Kartınızı takmak için buraya tıklayın", card_in_machine: "Kartınız makinede",
      card_aria: "Sonu 7421 olan demo banka kartı. ATM'ye takmak için tıklayın.",
      sign_24h: "7/24 ATM", key_cancel: "İPTAL", key_clear: "DÜZELT", key_enter: "ONAY",
      slot_insert: "Kartı takın", label_card: "KART", label_receipt: "FİŞ", label_cash: "PARA",
      receipt_save: "⤓ Fişi kaydet", receipt_aria: "İşlem fişiniz. Resim olarak kaydetmek için tıklayın.",
      cash_tag: "Paranızı almak için tıklayın", cash_aria: "Paranız: {notes}. Almak için tıklayın.",
      footer_keys: "Klavye: rakamlar · <kbd>Enter</kbd> · <kbd>Del</kbd>/<kbd>Backspace</kbd> · <kbd>Esc</kbd>",
      student: "Öğrenci",
      welcome: "Demo Bank'a hoş geldiniz", welcome_text: "Başlamak için lütfen kartınızı takınız.",
      welcome_sub: "Makinenin yanındaki demo karta tıklayın. Şifreniz sarı notta yazıyor.",
      pin_title: "Şifrenizi giriniz",
      pin_help: "4 haneli şifrenizi tuş takımından veya klavyeden girip <strong>ONAY</strong> tuşuna basınız.<br><strong>DÜZELT</strong> rakamları siler · <strong>İPTAL</strong> kartınızı iade eder.",
      pin_all4: "Lütfen şifrenizin 4 hanesini de girip ONAY tuşuna basınız.",
      opt_cancel_card: "İptal — kartı iade et", opt_exit: "Çıkış — kartı al", opt_menu: "Ana menü",
      opt_balance: "Bakiye Sorgulama", opt_withdraw: "Para Çekme", opt_history: "Hesap Hareketleri",
      opt_other: "Başka tutar", opt_back: "Geri", opt_confirm: "Tutarı onayla",
      opt_large: "Büyük banknot", opt_mixed: "Karışık banknot",
      menu_title: "Ana menü", menu_text: "Lütfen bir işlem seçiniz.", menu_sub: "Seçiminizin yanındaki tuşa basınız.",
      pin_ok: "Şifre doğru. Hoş geldiniz!",
      balance_title: "Bakiye Sorgulama", balance_sub: "•••• {last4} numaralı kartın kullanılabilir bakiyesi",
      balance_rules: "Her işlemde 50–500 ₺ arası, 50 ₺'nin katları olarak çekebilirsiniz.",
      history_title: "Hesap Hareketleri", h_when: "Tarih / saat", h_type: "İşlem", h_amount: "Tutar",
      h_after: "İşlem sonrası bakiye", h_none: "Henüz işlem yok.", h_aria: "Hesap hareketleri, en yenisi üstte",
      type_Withdrawal: "Para çekme", type_Deposit: "Para yatırma",
      withdraw_title: "Para Çekme", balance_label: "Bakiye:", choose_amount: "Bir tutar seçiniz.",
      rules: 'İşlem başına en az 50 ₺ — en fazla 500 ₺<br><span>Yalnızca 50 ₺\'nin katları · banknotlar: 50, 100 ve 200 ₺</span>',
      amount_title: "Tutar giriniz",
      amount_help: "50 ₺'nin katı bir tutar yazıp <strong>ONAY</strong> tuşuna basınız. <strong>DÜZELT</strong> tutarı siler.",
      amount_first: "Lütfen önce bir tutar yazınız, örneğin 150.",
      wait_title: "Lütfen bekleyiniz", wait_balance: "Bakiyeniz sorgulanıyor…", wait_history: "Hesap hareketleriniz yükleniyor…",
      wait_moment: "Bir dakika…", wait_withdraw: "{amount} çekme işleminiz gerçekleştiriliyor…",
      err_max: "Tek seferde en fazla 500 TL çekilebilir. Lütfen 500 TL veya daha az bir tutar giriniz.",
      err_min: "En az 50 TL çekilebilir. Lütfen 50 TL veya daha fazla bir tutar seçiniz.",
      err_step: "Bu ATM yalnızca 50, 100 ve 200 TL'lik banknot verir. Lütfen 50'nin katı bir tutar giriniz.",
      err_funds: "Yetersiz bakiye. Bakiyeniz: {balance}. Lütfen daha küçük bir tutar seçiniz.",
      err_whole: "Lütfen tam TL tutarı giriniz, örneğin 150.",
      try_again: "Lütfen tekrar deneyiniz.",
      notes_title: "{amount} — banknot seçiniz",
      dispense_title: "Paranız hazırlanıyor", dispensing: "<strong>{amount}</strong> veriliyor",
      counting: "Banknotlarınız sayılıyor… {n}", note_of: "Banknot {i} / {n}: {value} ₺",
      take_cash_title: "Lütfen paranızı alınız",
      withdrawn: "{amount} başarıyla çekildi. Yeni bakiye: {balance}.",
      take_cash: "<strong>Lütfen paranızı</strong> aşağıdaki bölmeden alınız.",
      take_card_title: "Lütfen kartınızı alınız", take_card: "Lütfen kartınızı alınız.",
      bye_receipt: "Demo Bank'ı kullandığınız için teşekkür ederiz. Fişiniz fiş bölmesinde — bir kopyasını kaydetmek için tıklayın.",
      bye: "Demo Bank'ı tercih ettiğiniz için teşekkür ederiz. İyi günler!",
      cancelled: "İşlem iptal edildi. Hesabınızda herhangi bir değişiklik yapılmadı.",
      not_accepted: "Kart kabul edilmedi", take_retry: "Lütfen kartınızı alıp tekrar deneyiniz.",
      went_wrong: "Bir sorun oluştu.",
      wrong_pin: "Yanlış şifre — {n} deneme hakkınız kaldı. Lütfen tekrar deneyiniz.",
      ejected_title: "Kart iade edildi", pin_limit: "Şifre deneme sınırı doldu — şifre 3 kez yanlış girildi. Kart iade edildi.",
      ejected_sub: "Güvenliğiniz için kartınız iade edildi. Lütfen kartınızı alıp daha sonra tekrar deneyiniz.",
      ejected_bye: "Şifre deneme sınırı doldu — lütfen kartınızı alınız.",
      pin_format: "Lütfen şifrenizin 4 hanesini de giriniz.",
      new_pin_format: "Yeni şifreniz tam 4 haneli olmalıdır. Lütfen tekrar deneyiniz.",
      ended_title: "Oturum sona erdi", ended: "Uzun süre işlem yapılmadığı için oturumunuz sona erdi.",
      ended_sub: "Kartınız iade ediliyor. Lütfen kartınızı alınız.",
      ended_bye: "Oturumunuz sona erdi. Yeni bir işlem için kartı tekrar takınız.",
      problem_title: "Hizmet sorunu", problem_sub: "Kartınız iade edilecek. Lütfen tekrar deneyiniz.",
      problem_bye: "Yaşanan aksaklık için özür dileriz. Lütfen tekrar deneyiniz.",
      server_error: "Banka sisteminde bir sorun oluştu. Lütfen tekrar deneyiniz.",
      network: "ATM şu anda bankaya bağlanamıyor. Lütfen kartınızı alıp tekrar deneyiniz.",
      warn_title: "Hâlâ orada mısınız?",
      warn_text: "Oturumunuz <strong id=\"warn-seconds\">{s}</strong> saniye içinde sona erecek ve kartınız iade edilecek.",
      warn_btn: "Devam et", timer_aria: "Oturumun kalan süresi",
      unused_btn: "Ekran tuşu (bu ekranda kullanılmıyor)",
      r_date: "TARİH", r_time: "SAAT", r_txn: "İŞLEM NO", r_card: "KART", r_withdrawal: "PARA ÇEKME",
      r_balance: "BAKİYE", r_notes: "BANKNOTLAR", r_bye: "İYİ GÜNLER", r_kept: "BU FİŞİ SAKLAYINIZ",
    },
  };
  let lang = localStorage.getItem("atm_lang") === "tr" ? "tr" : "en";
  const t = (key, vars = {}) => (I18N[lang][key] ?? I18N.en[key] ?? key)
    .replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
  const locale = () => (lang === "tr" ? "tr-TR" : "en-US");
  const RULES_HTML = () => `<p class="rules">${t("rules")}</p>`;
  /** Server error codes -> local text (the API always answers in English). */
  function serverMessage(data) {
    const map = {
      above_maximum: "err_max", below_minimum: "err_min", not_multiple_of_50: "err_step",
      invalid_amount: "err_whole", pin_limit_reached: "pin_limit", server_error: "server_error",
      network: "network",
    };
    if (data.error === "insufficient_funds" && typeof data.balance_tl === "number") {
      return t("err_funds", { balance: money(data.balance_tl) });
    }
    if (data.error === "incorrect_pin") {
      const n = data.attempts_remaining;
      return t("wrong_pin", { n, word: n === 1 ? "attempt" : "attempts" });
    }
    if (map[data.error]) return t(map[data.error]);
    return lang === "en" ? data.message || t("went_wrong") : t("went_wrong");
  }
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
  const cashMouth = $("#cash-mouth");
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
    redraw: null, // re-renders the current screen after a language switch
    receipt: null, // last printed receipt, kept until the next card
  };

  // Turkish lira: "2,000.00 ₺" (EN) / "2.000,00 ₺" (TR) for balances, "350 ₺" for whole amounts.
  const money = (n) => `${Number(n).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
  const lira = (n) => `${Number(n).toLocaleString(locale())} ₺`;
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
    /** Banknote counter: a fast flutter of soft clicks. */
    flutter(count, gap = 0.032) {
      for (let i = 0; i < count; i++) this.tone(900 + Math.random() * 500, 0.018, i * gap, "square", 0.018);
    },
    /** Thermal printer: one short buzz per printed line. */
    printLine() { for (let i = 0; i < 4; i++) this.tone(1900 + i * 60, 0.02, i * 0.022, "sawtooth", 0.012); },
  };
  const muteBtn = $("#mute-btn");
  function renderMute() {
    $("#mute-icon").textContent = sound.muted ? "🔇" : "🔊";
    $("#mute-label").textContent = sound.muted ? t("unmute") : t("mute");
    muteBtn.title = sound.muted ? t("unmute") : t("mute");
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
      pinMsg.textContent = t("pin_form_bad");
      sound.error();
      pinInput.focus();
      return;
    }
    localStorage.setItem("atm_demo_pin", value);
    showPin();
    pinInput.value = "";
    pinMsg.className = "form-msg ok";
    pinMsg.textContent = t("pin_form_ok", { pin: value });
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
      return { status: 0, data: { error: "network", message: I18N.en.network } };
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
    let html = `<div class="scr-head"><h1 class="scr-title">${esc(title)}</h1>${timer ? `<span class="timer" id="timer" aria-label="${esc(t("timer_aria"))}"></span>` : ""}</div>`;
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
      btn.setAttribute("aria-label", opt ? opt.label : t("unused_btn"));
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
    state.redraw = () => welcomeScreen(note);
    render({
      title: t("welcome"),
      timer: false,
      body: `
        <div class="welcome-card" aria-hidden="true"></div>
        <p class="scr-text"><strong>${esc(t("welcome_text"))}</strong></p>
        <p class="scr-sub">${esc(t("welcome_sub"))}</p>
        ${note ? `<p class="msg msg-info">${esc(note)}</p>` : ""}`,
    });
  }

  function pinScreen(message, kind = "error") {
    state.buffer = "";
    state.redraw = () => pinScreen(message, kind);
    render({
      title: t("pin_title"),
      input: "pin",
      body: `
        <div class="pin-boxes" id="pin-boxes" aria-label="PIN digits entered"></div>
        ${message ? `<p class="msg msg-${kind} ${kind === "error" ? "shake" : ""}" role="alert">${esc(message)}</p>` : ""}
        <p class="scr-sub">${t("pin_help")}</p>`,
      options: { R4: { label: t("opt_cancel_card"), kind: "danger", action: () => cancel() } },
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
    state.redraw = () => menuScreen(message);
    render({
      title: t("menu_title"),
      layout: "center",
      body: `<p class="scr-text">${esc(t("menu_text"))}</p>
             <p class="scr-sub">${esc(t("menu_sub"))}</p>
             ${message ? `<p class="msg msg-success">${esc(message)}</p>` : ""}`,
      options: {
        L1: { label: t("opt_balance"), action: balanceScreen },
        L2: { label: t("opt_withdraw"), action: () => withdrawScreen() },
        R1: { label: t("opt_history"), action: historyScreen },
        R4: { label: t("opt_exit"), kind: "danger", action: () => exitSession() },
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
    loadingScreen(t("wait_balance"));
    const acc = await loadAccount();
    if (!acc) return;
    showBalance(acc);
  }
  function showBalance(acc) {
    state.redraw = () => showBalance(acc);
    render({
      title: t("balance_title"),
      layout: "top",
      body: `<p class="scr-sub">${esc(t("balance_sub", { last4: acc.card_last4 }))}</p>
             <p class="scr-big">${money(acc.balance_tl)}</p>
             <p class="scr-sub">${esc(t("balance_rules"))}</p>`,
      options: {
        L4: { label: t("opt_withdraw"), action: () => withdrawScreen() },
        R4: { label: t("opt_menu"), action: () => menuScreen() },
      },
    });
  }

  async function historyScreen() {
    loadingScreen(t("wait_history"));
    const acc = await loadAccount();
    if (!acc) return;
    showHistory(acc);
  }
  function showHistory(acc) {
    state.redraw = () => showHistory(acc);
    const rows = acc.transactions.map((tx, i) => {
      const d = new Date(tx.timestamp * 1000);
      const when = d.toLocaleString(locale(), { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
      const out = tx.type === "Withdrawal";
      const isNew = state.lastWithdrawal && i === 0 && Math.abs(tx.timestamp - state.lastWithdrawal) < 2;
      const notes = tx.notes && tx.notes.length ? `<small class="notes-line">${esc(notesText(tx.notes))}</small>` : "";
      return `<tr${isNew ? ' class="is-new"' : ""}><td>${esc(when)}</td><td>${esc(t("type_" + tx.type))}${notes}</td>
              <td class="num ${out ? "neg" : "pos"}">${out ? "−" : "+"}${money(tx.amount_tl)}</td>
              <td class="num">${money(tx.balance_after_tl)}</td></tr>`;
    }).join("");
    render({
      title: t("history_title"),
      layout: "history",
      body: `<div class="history-wrap" tabindex="0" aria-label="${esc(t("h_aria"))}">
        <table class="history">
          <caption class="sr-only">${esc(t("h_aria"))}</caption>
          <thead><tr><th>${esc(t("h_when"))}</th><th>${esc(t("h_type"))}</th><th class="num">${esc(t("h_amount"))}</th><th class="num">${esc(t("h_after"))}</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="4">${esc(t("h_none"))}</td></tr>`}</tbody>
        </table></div>`,
      options: {
        L4: { label: t("opt_withdraw"), action: () => withdrawScreen() },
        R4: { label: t("opt_menu"), action: () => menuScreen() },
      },
    });
  }

  function amountOption(amount) {
    return { label: lira(amount), action: () => submitWithdrawal(amount) };
  }

  async function withdrawScreen(message) {
    if (!state.account) {
      loadingScreen(t("wait_moment"));
      if (!(await loadAccount())) return;
    }
    state.redraw = () => withdrawScreen(message);
    render({
      title: t("withdraw_title"),
      layout: "center",
      body: `${RULES_HTML()}
             <p class="scr-sub">${esc(t("balance_label"))} <strong>${money(state.account.balance_tl)}</strong></p>
             ${message ? `<p class="msg msg-error shake" role="alert">${esc(message)}</p>` : `<p class="scr-sub">${esc(t("choose_amount"))}</p>`}`,
      options: {
        L1: amountOption(QUICK[0]), L2: amountOption(QUICK[1]), L3: amountOption(QUICK[2]),
        R1: amountOption(QUICK[3]), R2: amountOption(QUICK[4]),
        R3: { label: t("opt_other"), action: () => otherAmountScreen() },
        L4: { label: t("opt_menu"), action: () => menuScreen() },
        R4: { label: t("opt_exit"), kind: "danger", action: () => exitSession() },
      },
    });
  }

  function otherAmountScreen(message) {
    state.buffer = "";
    state.redraw = () => otherAmountScreen(message);
    render({
      title: t("amount_title"),
      input: "amount",
      layout: "top",
      body: `${RULES_HTML()}
             <div class="amount-display" id="amount-display" aria-live="polite"></div>
             ${message ? `<p class="msg msg-error shake" role="alert">${esc(message)}</p>` : `<p class="scr-sub">${t("amount_help")}</p>`}`,
      options: {
        L4: { label: t("opt_back"), action: () => withdrawScreen() },
        R4: { label: t("opt_confirm"), kind: "ok", action: () => submitAmount() },
      },
    });
    drawAmount();
  }
  function drawAmount() {
    const el = $("#amount-display");
    if (el) el.innerHTML = `${esc(state.buffer || "")}<span class="caret"></span> ₺`;
  }

  function loadingScreen(text) {
    state.redraw = null;
    render({ title: t("wait_title"), body: `<div class="spinner" aria-hidden="true"></div><p class="scr-text">${esc(text)}</p>` });
  }

  function messageScreen(title, text, kind = "info", sub = "") {
    state.redraw = null;
    render({
      title,
      body: `<p class="msg msg-${kind}" role="alert">${esc(text)}</p>${sub ? `<p class="scr-sub">${esc(sub)}</p>` : ""}`,
    });
  }

  /* ------------------------------------------------------------------- flow */
  async function insertCard() {
    if (state.cardIn || state.busy) return;
    state.busy = true;
    sound.key();
    setCardControls(true);
    const pin = getPin();
    clearReceipt();
    const request = api("POST", "/api/card", pin !== DEFAULT_PIN ? { new_pin: pin } : {});
    await animateInsert();
    const r = await request;
    state.busy = false;
    if (r.status !== 200) {
      sound.error();
      const text = r.data.error === "invalid_pin_format" ? t("new_pin_format") : serverMessage(r.data);
      messageScreen(t("not_accepted"), text, "error", t("take_retry"));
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
      pinScreen(t("pin_all4"));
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
      menuScreen(t("pin_ok"));
      return;
    }
    if (r.status === 401 && r.data.error === "incorrect_pin") {
      sound.error();
      pinScreen(serverMessage(r.data));
      return;
    }
    if (r.status === 403 && r.data.error === "pin_limit_reached") {
      sound.error();
      stopTimer();
      messageScreen(t("ejected_title"), serverMessage(r.data), "error", t("ejected_sub"));
      await wait(2800);
      await finishSession(t("ejected_bye"));
      return;
    }
    if (r.status === 400) {
      sound.error();
      pinScreen(r.data.error === "invalid_pin_format" ? t("pin_format") : serverMessage(r.data));
      return;
    }
    handleFailure(r);
  }

  function submitAmount() {
    if (!state.buffer) {
      sound.error();
      otherAmountScreen(t("amount_first"));
      return;
    }
    submitWithdrawal(parseInt(state.buffer, 10), true);
  }

  function submitWithdrawal(amount, fromOther = false) {
    const retry = (msg) => { sound.error(); fromOther ? otherAmountScreen(msg) : withdrawScreen(msg); };
    // Instant client-side feedback; the server checks the same rules again.
    if (amount > MAX) return retry(t("err_max"));
    if (amount < MIN) return retry(t("err_min"));
    if (amount % STEP) return retry(t("err_step"));
    if (state.account && amount > state.account.balance_tl) {
      return retry(t("err_funds", { balance: money(state.account.balance_tl) }));
    }
    const large = breakdown(amount, "large");
    const mixed = breakdown(amount, "mixed");
    if (notesText(large) === notesText(mixed)) return withdraw(amount, "large", fromOther);
    noteChoiceScreen(amount, large, mixed, fromOther);
  }

  function noteChoiceScreen(amount, large, mixed, fromOther) {
    const preview = (notes) => notes.map((x) =>
      `<span class="note-chip"><img src="${NOTE_IMG(x.note)}" alt="">${x.note} ₺ × ${x.count}</span>`).join("");
    state.redraw = () => noteChoiceScreen(amount, large, mixed, fromOther);
    render({
      title: t("notes_title", { amount: lira(amount) }),
      layout: "mid",
      body: `<div class="note-options">
               <div class="note-option"><strong>◀ ${esc(t("opt_large"))}</strong><div>${preview(large)}</div></div>
               <div class="note-option"><strong>${esc(t("opt_mixed"))} ▶</strong><div>${preview(mixed)}</div></div>
             </div>`,
      options: {
        L1: { label: t("opt_back"), action: () => (fromOther ? otherAmountScreen() : withdrawScreen()) },
        R1: { label: t("opt_exit"), kind: "danger", action: () => exitSession() },
        L4: { label: t("opt_large"), kind: "ok", action: () => withdraw(amount, "large", fromOther) },
        R4: { label: t("opt_mixed"), kind: "ok", action: () => withdraw(amount, "mixed", fromOther) },
      },
    });
  }

  async function withdraw(amount, mode, fromOther) {
    const retry = (msg) => { sound.error(); fromOther ? otherAmountScreen(msg) : withdrawScreen(msg); };
    loadingScreen(t("wait_withdraw", { amount: lira(amount) }));
    state.busy = true;
    const r = await api("POST", "/api/withdraw", { amount_tl: amount, notes: mode });
    state.busy = false;
    if (r.status === 400) {
      if (typeof r.data.balance_tl === "number" && state.account) state.account.balance_tl = r.data.balance_tl;
      const text = serverMessage(r.data);
      return retry(r.data.error === "insufficient_funds" ? text : `${text} ${t("try_again")}`);
    }
    if (r.status !== 200) return handleFailure(r);
    state.account.balance_tl = r.data.balance_tl;
    state.lastWithdrawal = r.data.timestamp;
    await dispense(r.data);
  }

  async function dispense({ amount_tl: amount, balance_tl: balance, notes, timestamp, transaction_id: txn }) {
    state.busy = true;
    state.redraw = null;
    const sequence = notes.flatMap((x) => Array(x.count).fill(x.note)); // largest notes first
    render({ title: t("dispense_title"), body: `<div class="spinner" aria-hidden="true"></div>
      <p class="scr-text">${t("dispensing", { amount: esc(lira(amount)) })}</p>
      <p class="notes-summary">${esc(notesText(notes))}</p>
      <p class="scr-sub" id="note-count">${esc(t("counting", { n: "" }))}</p>` });
    cashEl.classList.remove("is-taken", "is-ready");
    cashEl.querySelectorAll(".note").forEach((n) => n.remove());
    cashMouth.classList.add("is-glowing");

    // 1. The counter inside the machine riffles through the notes.
    sound.motor();
    await wait(450);
    const counter = () => $("#note-count");
    for (let i = 1; i <= sequence.length; i++) {
      sound.flutter(5);
      if (counter()) counter().textContent = t("counting", { n: `${i} / ${sequence.length}` });
      await wait(190);
    }
    await wait(300);

    // 2. Notes slide out one by one, largest first, and open into a fan.
    const mid = (sequence.length - 1) / 2;
    const spread = sequence.length > 1 ? Math.min(9, 36 / (sequence.length - 1)) : 0;
    for (let i = 0; i < sequence.length; i++) {
      const note = document.createElement("span");
      note.className = "note";
      note.dataset.value = sequence[i];
      note.style.backgroundImage = `url(${NOTE_IMG(sequence[i])})`;
      const angle = (i - mid) * spread;
      const y = 4 + i * 1.5;
      cashEl.insertBefore(note, cashEl.querySelector(".cash__tag"));
      note.animate(
        [{ transform: "translate(-50%, -115%) rotate(0deg)" },
         { transform: `translate(-50%, ${y}px) rotate(0deg)`, offset: 0.65 },
         { transform: `translate(-50%, ${y}px) rotate(${angle}deg)` }],
        { duration: reducedMotion ? 1 : 700, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      sound.tone(620 + (i % 2) * 90, 0.05, 0, "square", 0.035);
      if (counter()) counter().textContent = t("note_of", { i: i + 1, n: sequence.length, value: sequence[i] });
      await wait(430);
    }
    await wait(350);
    printReceipt({ amount, balance, timestamp, notes, txn });
    cashEl.classList.add("is-ready");
    cashEl.tabIndex = 0;
    cashEl.setAttribute("aria-label", t("cash_aria", { notes: notesText(notes) }));
    cashLight.classList.add("is-blinking");
    sound.alert();
    const takeCashScreen = () => render({
      title: t("take_cash_title"),
      body: `<p class="msg msg-success">${esc(t("withdrawn", { amount: lira(amount), balance: money(balance) }))}</p>
             <p class="notes-summary">${esc(notesText(notes))}</p>
             <p class="scr-text">${t("take_cash")}</p>
             <div class="big-arrow" aria-hidden="true">⬇</div>`,
    });
    takeCashScreen();
    state.redraw = takeCashScreen;
    state.busy = false;
    state.onCashTaken = async () => {
      state.onCashTaken = null;
      state.redraw = null;
      cashEl.classList.add("is-taken");
      cashEl.classList.remove("is-ready");
      cashEl.tabIndex = -1;
      cashLight.classList.remove("is-blinking");
      cashMouth.classList.remove("is-glowing");
      sound.ok();
      await wait(650);
      cashEl.querySelectorAll(".note").forEach((n) => n.remove());
      cashEl.classList.remove("is-taken");
      await finishSession(t("bye_receipt"));
    };
    setTimeout(() => cashEl.focus({ preventScroll: true }), 400);
  }

  /* ---------------------------------------------------------------- receipt */
  const RECEIPT_W = 26;
  /** Receipt lines in the current language, Turkish bank style (dd.mm.yyyy, 1.234,56 TL). */
  function receiptLines({ amount, balance, timestamp, notes, txn }) {
    const d = new Date(timestamp * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    const num = (n) => Number(n).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const row = (label, value) => label + String(value).padStart(Math.max(1, RECEIPT_W - label.length));
    const centre = (text) => text.padStart(Math.floor((RECEIPT_W + text.length) / 2)).padEnd(RECEIPT_W);
    const line = "-".repeat(RECEIPT_W);
    return [
      centre("DEMO BANK A.Ş."), centre("ATM 0742 · İSTANBUL"), line,
      row(t("r_date"), `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`),
      row(t("r_time"), `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`),
      row(t("r_txn"), String(txn ?? 0).padStart(6, "0")),
      row(t("r_card"), "**** **** **** 7421"), line,
      row(t("r_withdrawal"), `${num(amount)} TL`),
      `${t("r_notes")}:`,
      ...notes.map((x) => row(`  ${x.note} TL x ${x.count}`, num(x.note * x.count))),
      row(t("r_balance"), `${num(balance)} TL`), line,
      centre(t("r_bye")), centre(t("r_kept")),
    ];
  }

  async function printReceipt(data) {
    state.receipt = data;
    const lines = receiptLines(data);
    const textEl = $("#receipt-text");
    textEl.textContent = "";
    receiptEl.classList.remove("is-out", "is-done");
    receiptEl.classList.add("is-printing");
    const lineH = parseFloat(getComputedStyle(textEl).lineHeight) || 14;
    const shown = [];
    for (const l of lines) {
      shown.push(l);
      textEl.textContent = shown.join("\n");
      receiptEl.style.setProperty("--fed", `${Math.round(shown.length * lineH + 10)}px`);
      sound.printLine();
      await wait(110);
    }
    receiptEl.classList.add("is-done");
    receiptEl.tabIndex = 0;
    receiptEl.setAttribute("aria-label", t("receipt_aria"));
  }

  function clearReceipt() {
    state.receipt = null;
    receiptEl.classList.remove("is-printing", "is-done", "is-out");
    receiptEl.style.removeProperty("--fed");
    receiptEl.tabIndex = -1;
    $("#receipt-text").textContent = "";
  }

  /** Draws the whole receipt on a canvas and downloads it as a PNG. */
  function saveReceipt() {
    if (!state.receipt) return;
    const lines = receiptLines(state.receipt);
    const scale = 2, pad = 22, lh = 21, font = '15px Consolas, "Courier New", monospace';
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.font = font;
    const w = Math.ceil(ctx.measureText("M".repeat(RECEIPT_W)).width) + pad * 2;
    const h = lines.length * lh + pad * 2 + 14;
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    ctx.fillStyle = "#fffdf5";
    ctx.beginPath(); // paper with a torn (zig-zag) bottom edge
    ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h - 8);
    for (let x = w; x > 0; x -= 8) { ctx.lineTo(x - 4, h); ctx.lineTo(x - 8, h - 8); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#1f2937";
    ctx.font = font;
    ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, pad, pad + i * lh));
    canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `demo-bank-receipt-${String(state.receipt.txn ?? 0).padStart(6, "0")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
    sound.key();
  }
  receiptEl.addEventListener("click", saveReceipt);

  async function finishSession(message) {
    stopTimer();
    state.busy = true;
    state.redraw = null;
    render({
      title: t("take_card_title"),
      timer: false,
      body: `<p class="scr-text"><strong>${esc(t("take_card"))}</strong></p>
             <p class="scr-sub">${esc(message)}</p>`,
    });
    await ejectCard();
    state.busy = false;
  }

  function exitSession() { finishSession(t("bye")); }
  function cancel() {
    if (!state.cardIn || state.busy) return;
    finishSession(t("cancelled"));
  }

  async function sessionEnded() {
    if (!state.cardIn) return;
    stopTimer();
    state.busy = true;
    sound.error();
    retractCash();
    messageScreen(t("ended_title"), t("ended"), "error", t("ended_sub"));
    await wait(2200);
    await finishSession(t("ended_bye"));
  }

  function handleFailure(r) {
    if (isSessionLoss(r)) return sessionEnded();
    sound.error();
    stopTimer();
    messageScreen(t("problem_title"), serverMessage(r.data), "error", t("problem_sub"));
    setTimeout(() => finishSession(t("problem_bye")), 2400);
  }

  function retractCash() {
    if (cashEl.querySelector(".note")) {
      cashEl.querySelectorAll(".note").forEach((n) => n.remove());
      cashEl.classList.remove("is-ready", "is-taken");
      cashLight.classList.remove("is-blinking");
      cashMouth.classList.remove("is-glowing");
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
      <h2 id="warn-title">${esc(t("warn_title"))}</h2>
      <p>${t("warn_text", { s: remaining() })}</p>
      <button type="button" data-continue>${esc(t("warn_btn"))}</button></div>`;
    screenEl.appendChild(overlay);
    overlay.querySelector("button").focus({ preventScroll: true });
  }
  function hideWarning() {
    const o = $("#warn-overlay");
    if (o) o.remove();
  }

  // Any click inside the machine or keypad counts as activity.
  $(".atm").addEventListener("pointerdown", () => { if (state.warned) return; activity(); });

  /* -------------------------------------------------------- language switch */
  function renderStudent() {
    $("#student-line").textContent = state.student ? `${t("student")}: ${state.student}` : "";
  }
  function applyLanguage() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    document.querySelectorAll(".lang-switch [data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    renderMute();
    renderStudent();
    if (state.receipt && receiptEl.classList.contains("is-done")) {
      $("#receipt-text").textContent = receiptLines(state.receipt).join("\n");
      receiptEl.setAttribute("aria-label", t("receipt_aria"));
    }
  }
  document.querySelectorAll(".lang-switch [data-lang]").forEach((btn) => btn.addEventListener("click", () => {
    if (btn.dataset.lang === lang) return;
    lang = btn.dataset.lang;
    localStorage.setItem("atm_lang", lang);
    sound.key();
    applyLanguage();
    pinMsg.textContent = "";
    // Redraw the current screen; screens in the middle of an action pick the language up on the next screen.
    if (state.redraw && !state.busy) {
      const buffer = state.buffer;
      state.redraw();
      if (state.input) { state.buffer = buffer; state.input === "pin" ? drawPin() : drawAmount(); }
    }
  }));

  /* ---------------------------------------------------------------- startup */
  applyLanguage();
  setCardControls(false);
  welcomeScreen();
  fetch("/health").then((r) => r.json()).then((h) => {
    state.student = [h.student, h.student_id].filter(Boolean).join(" · ");
    renderStudent();
  }).catch(() => {});
})();
