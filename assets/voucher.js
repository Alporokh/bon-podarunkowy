/* Shared voucher generator. Each studio page calls Voucher.start(brand) with its own
   config and draw() function, so a page never contains the other studio's data. */
(() => {
  "use strict";

  /* ---------------- Small helpers ---------------- */
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const plDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}.${m}.${y}`; };
  function addMonths(iso, months) {
    const [y, m, d] = iso.split("-").map(Number);
    const target = new Date(y, m - 1 + months, 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(d, last));
    return isoDate(target);
  }
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 3200);
  }
  function slug(s) {
    return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L")
      .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  }

  // Polish plural: 1 miesiąc, 2-4 miesiące (not 12-14), otherwise miesięcy
  const plMonths = (n) => n === 1 ? "miesiąc"
    : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? "miesiące" : "miesięcy";

  // UI strings - Polish by default, a page can override any of them via `ui`
  const DEFAULT_UI = {
    noItem: "- bez zabiegu -",
    customItem: "Inny zabieg (wpisz)…",
    validHint: (m) => `Ważność liczona automatycznie: ${m} ${plMonths(m)} od daty zakupu. Możesz ją zmienić ręcznie.`,
    needNumber: "Wpisz numer bonu.",
    needName: "Wpisz imię i nazwisko osoby obdarowanej.",
    downloaded: "Bon pobrany jako JPEG.",
    pdfDownloaded: "Bon pobrany jako PDF - gotowy do druku na A4.",
    pdfTwoPages: " Strona 1 z życzeniami, strona 2 bez.",
    shared: "Bon udostępniony.",
    shareFailed: "Nie udało się udostępnić - spróbuj pobrać JPEG.",
    textCopied: "Treść wiadomości skopiowana.",
    copyFailed: "Nie udało się skopiować.",
    historyEmpty: "Brak - bony pojawią się tu po pobraniu lub wysłaniu.",
    filePrefix: "bon",
    noNumber: "bez-numeru"
  };

  function start(b) {
    const key = b.key;
    const T = Object.assign({}, DEFAULT_UI, b.ui);
    const currency = b.currency || "zł";
    const amountRe = /^\d[\d\s]*(zł|pln|kč|czk)$/i;
    const dateText = b.formatDate || plDate;
    const year = new Date().getFullYear();

    function nextNumber() {
      const last = store.get(`bon.last.${key}.${year}`, 0);
      return `${b.prefix}-${year}-${pad(last + 1, 3)}`;
    }
    function rememberNumber(number) {
      const m = number.match(/-(\d{4})-(\d+)$/);
      if (!m || Number(m[1]) !== year) return;
      const k = `bon.last.${key}.${year}`;
      store.set(k, Math.max(store.get(k, 0), Number(m[2])));
    }

    const values = () => {
      // a bare number ("500") is an amount voucher - show it as "500 zł"
      let item = $("item").value.trim();
      if (/^\d[\d\s]*$/.test(item)) item += " " + currency;
      // optional separate amount field (pages that have one)
      let amount = $("amount") ? $("amount").value.trim() : "";
      if (/^\d[\d\s]*([.,]\d+)?$/.test(amount)) amount += " " + currency;
      return {
        number: $("number").value.trim(),
        name: $("name").value.trim(),
        item,
        amount,
        // optional personal wishes (pages that have the field)
        wishes: $("wishes") ? $("wishes").value.trim() : "",
        isAmount: amountRe.test(item),
        issued: $("issued").value,
        valid: $("valid").value,
        validText: $("valid").value ? dateText($("valid").value) : ""
      };
    };

    /* ---------------- Canvas drawing helpers ---------------- */
    const canvas = $("voucher");
    const W = canvas.width, H = canvas.height;
    function loadImage(src) {
      return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    }
    const assets = {};

    // drawing helpers bound to one canvas (the on-screen preview or an off-screen export canvas)
    function helpers(cv) {
    const ctx = cv.getContext("2d");
    // letter-spaced text, drawn glyph by glyph (ctx.letterSpacing is not universal yet)
    function spaced(text, x, y, spacing, align = "left") {
      const chars = [...text];
      const widths = chars.map((c) => ctx.measureText(c).width);
      const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
      let cx = align === "right" ? x - total : align === "center" ? x - total / 2 : x;
      const prev = ctx.textAlign; ctx.textAlign = "left";
      chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i] + spacing; });
      ctx.textAlign = prev;
      return total;
    }
    // largest font size (<= max) that keeps text within maxWidth
    function fit(text, fontFn, max, min, maxWidth) {
      let size = max;
      ctx.font = fontFn(size);
      while (size > min && ctx.measureText(text).width > maxWidth) { size -= 2; ctx.font = fontFn(size); }
      return size;
    }
    // wrap into at most `lines` lines, shrinking font until it fits
    function wrapFit(text, fontFn, max, min, maxWidth, lines) {
      for (let size = max; size >= min; size -= 2) {
        ctx.font = fontFn(size);
        const words = text.split(/\s+/); const out = []; let line = "";
        for (const w of words) {
          const test = line ? line + " " + w : w;
          if (ctx.measureText(test).width <= maxWidth || !line) line = test; else { out.push(line); line = w; }
        }
        if (line) out.push(line);
        if (out.length <= lines && out.every((l) => ctx.measureText(l).width <= maxWidth)) return { size, lines: out };
      }
      ctx.font = fontFn(min);
      return { size: min, lines: [text] };
    }
    function diagonalGradient(angleDeg, stops) {
      const a = (angleDeg - 90) * Math.PI / 180;
      const len = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a));
      const cx = W / 2, cy = H / 2, dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
      const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      stops.forEach(([p, c]) => g.addColorStop(p, c));
      return g;
    }
    return { ctx, W, H, spaced, fit, wrapFit, diagonalGradient, loadImage, assets };
    }
    const h = helpers(canvas);

    // pages may add drawPrint(): a black-and-white design used for the printable PDF
    const printView = () => !!(b.drawPrint && $("printPreview") && $("printPreview").checked);
    function paint(hh, print, override) {
      hh.ctx.clearRect(0, 0, W, H);
      (print ? b.drawPrint : b.draw).call(b, Object.assign(values(), override), hh);
    }
    function render() { paint(h, printView()); }
    // the colour or print version, reusing the preview canvas when it already shows that version
    function exportCanvas(print, override) {
      if (print === printView() && !override) return canvas;
      const off = document.createElement("canvas"); off.width = W; off.height = H;
      paint(helpers(off), print, override);
      return off;
    }

    /* ---------------- Export ---------------- */
    const toBlob = (type, q, cv = exportCanvas(false)) => new Promise((res) => cv.toBlob(res, type, q));
    function fileName() {
      const v = values();
      return `${T.filePrefix}-${b.fileSlug}-${slug(v.number || T.noNumber)}${v.name ? "-" + slug(v.name) : ""}.jpg`;
    }
    function validate() {
      const v = values();
      if (!v.number) { $("number").focus(); toast(T.needNumber); return null; }
      if (!v.name) { $("name").focus(); toast(T.needName); return null; }
      return v;
    }
    function logIssued(v) {
      rememberNumber(v.number);
      const list = store.get(`bon.history.${key}`, []).filter((x) => x.number !== v.number);
      list.unshift({ number: v.number, name: v.name, item: [v.item, v.amount].filter(Boolean).join(" · "), valid: v.validText });
      store.set(`bon.history.${key}`, list.slice(0, 50));
      renderHistory();
    }
    function renderHistory() {
      const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const list = store.get(`bon.history.${key}`, []);
      $("historyBody").innerHTML = list.length
        ? list.map((x) => `<tr><td>${esc(x.number)}</td><td>${esc(x.name)}</td><td>${esc(x.item)}</td><td>${esc(x.valid)}</td></tr>`).join("")
        : `<tr><td colspan="4" style="color:var(--muted)">${T.historyEmpty}</td></tr>`;
    }
    async function download(v) {
      const blob = await toBlob("image/jpeg", 0.93);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = fileName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      logIssued(v);
    }

    $("download").addEventListener("click", async () => {
      const v = validate(); if (!v) return;
      await download(v); toast(T.downloaded);
    });

    /* Print-ready PDF: A4 landscape, voucher 240 mm wide centred, with cut marks.
       One page per JPEG. Written by hand, so no PDF library is needed. */
    function pdfFromJpegs(jpegs, title) {
      const mm = 72 / 25.4, PW = 297 * mm, PH = 210 * mm;
      const w = 240 * mm, ht = w * H / W, x = (PW - w) / 2, y = (PH - ht) / 2;
      const f = (n) => n.toFixed(2), gap = 3 * mm, len = 7 * mm;
      let marks = "";
      for (const cx of [x, x + w]) for (const cy of [y, y + ht]) {
        const sx = cx === x ? -1 : 1, sy = cy === y ? -1 : 1;
        marks += `${f(cx + sx * gap)} ${f(cy)} m ${f(cx + sx * (gap + len))} ${f(cy)} l S ` +
                 `${f(cx)} ${f(cy + sy * gap)} m ${f(cx)} ${f(cy + sy * (gap + len))} l S `;
      }
      const content = `q ${f(w)} 0 0 ${f(ht)} ${f(x)} ${f(y)} cm /Im0 Do Q 0.4 w 0.55 G ${marks}`;
      // PDF strings: keep the title ASCII so no font/encoding is needed
      const ascii = title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L")
        .replace(/[^\x20-\x7E]/g, "").replace(/[()\\]/g, "");
      // objects: 1 catalog, 2 page tree, then page / content / image for each page, then info
      const pageIds = jpegs.map((_, i) => 3 + i * 3);
      const objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${jpegs.length} >>`
      ];
      jpegs.forEach((jpeg, i) => {
        const id = pageIds[i];
        objs.push(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(PW)} ${f(PH)}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
          [`<< /Length ${content.length} >>\nstream\n`, content, "\nendstream"],
          [`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream"]
        );
      });
      objs.push(`<< /Title (${ascii}) /Producer (Voucher generator) >>`);
      const enc = new TextEncoder(), parts = [], offsets = [];
      let pos = 0;
      const put = (p) => { const u = typeof p === "string" ? enc.encode(p) : p; parts.push(u); pos += u.length; };
      put("%PDF-1.4\n"); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
      objs.forEach((o, i) => { offsets.push(pos); put(`${i + 1} 0 obj\n`); [].concat(o).forEach(put); put("\nendobj\n"); });
      const xref = pos;
      put(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join(""));
      put(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
      return new Blob(parts, { type: "application/pdf" });
    }

    if ($("pdf")) $("pdf").addEventListener("click", async () => {
      const v = validate(); if (!v) return;
      const print = !!b.drawPrint;
      const jpegOf = async (cv) => new Uint8Array(await (await toBlob("image/jpeg", 0.95, cv)).arrayBuffer());
      // with wishes: page 1 with them, page 2 the same voucher without - the client prints the one they prefer
      const pages = [await jpegOf(exportCanvas(print))];
      if (v.wishes) pages.push(await jpegOf(exportCanvas(print, { wishes: "" })));
      const blob = pdfFromJpegs(pages, b.subject(v));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = fileName().replace(/\.jpg$/, ".pdf");
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      logIssued(v); toast(T.pdfDownloaded + (v.wishes ? T.pdfTwoPages : ""));
    });

    $("share").addEventListener("click", async () => {
      const v = validate(); if (!v) return;
      const blob = await toBlob("image/jpeg", 0.93);
      const file = new File([blob], fileName(), { type: "image/jpeg" });
      // Phones (and some desktops): native share sheet with the JPEG attached - WhatsApp, Messenger, Mail, Gmail…
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: b.subject(v), text: b.message(v) });
          logIssued(v); toast(T.shared);
        } catch (e) { if (e.name !== "AbortError") toast(T.shareFailed); }
        return;
      }
      // Desktop fallback: download the file, copy the image, open a pre-filled message
      await download(v);
      try {
        const png = await toBlob("image/png");
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      } catch { /* clipboard images not supported here - the downloaded file still works */ }
      $("sendBox").hidden = false;
      $("sendBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    $("mailBtn").addEventListener("click", () => {
      const v = values();
      location.href = `mailto:${encodeURIComponent($("email").value.trim())}?subject=${encodeURIComponent(b.subject(v))}&body=${encodeURIComponent(b.message(v))}`;
    });
    $("waBtn").addEventListener("click", () => {
      window.open(`https://wa.me/?text=${encodeURIComponent(b.message(values()))}`, "_blank", "noopener");
    });
    $("copyText").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.message(values())); toast(T.textCopied); }
      catch { toast(T.copyFailed); }
    });

    /* ---------------- Wiring ---------------- */
    $("nextNumber").addEventListener("click", () => { $("number").value = nextNumber(); render(); });
    ["number", "name", "item", "amount", "wishes", "valid", "printPreview"].forEach((id) => $(id) && $(id).addEventListener("input", render));
    $("issued").addEventListener("input", () => {
      if ($("issued").value) $("valid").value = addMonths($("issued").value, b.validityMonths);
      render();
    });

    // treatment dropdown: grouped list, plus "Inny zabieg…" which reveals a free-text field
    const CUSTOM = "__custom";
    $("itemSelect").addEventListener("change", () => {
      const custom = $("itemSelect").value === CUSTOM;
      $("item").hidden = !custom;
      $("item").value = custom ? "" : $("itemSelect").value;
      if (custom) $("item").focus();
      render();
    });

    (async function init() {
      $("itemLabel").textContent = b.itemLabel;
      const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      $("itemSelect").innerHTML = `<option value="">${esc(T.noItem)}</option>` +
        Object.entries(b.items).map(([group, list]) =>
          `<optgroup label="${esc(group)}">` + list.map((i) => `<option value="${esc(i)}">${esc(i)}</option>`).join("") + `</optgroup>`
        ).join("") +
        `<option value="${CUSTOM}">${esc(T.customItem)}</option>`;
      $("validHint").textContent = T.validHint(b.validityMonths);
      $("issued").value = isoDate(new Date());
      $("valid").value = addMonths($("issued").value, b.validityMonths);
      $("number").value = nextNumber();
      render();
      renderHistory();
      // wait for the brand fonts (incl. Polish glyphs) and decorative assets, then redraw
      const sample = b.fontSample || "ĄąĆćĘęŁłŃńÓóŚśŹźŻż Aa";
      await Promise.allSettled([...b.fonts.map((f) => document.fonts.load(f, sample)), b.prepare(h)]);
      render();
    })();
  }

  window.Voucher = { start };
})();
