/* Push giá tấm nhỏ vào Ghi chú — content.bundle.js v2.0.5 (đã ký; build 2026-12-15T06:10:06.632Z) */
(function () {
  if (window["__payload_content_bundle_js"]) return;
  window["__payload_content_bundle_js"] = "2.0.5";
  try { document.documentElement.setAttribute("data-pgc-payload", "2.0.5"); } catch (e) {}
(function () {
  /******************** Utils & Config ********************/
  const SELECTORS = {
    table: ".ant-table-wrapper table",
    thead: "thead",
    tbody: "tbody",
  };

  // Tìm scope đúng: modal đang mở có .ant-table-wrapper, nếu không có thì dùng document
  function getScope() {
    // AntD v4/v5: modal container
    const modals = Array.from(document.querySelectorAll(".ant-modal, .ant-modal-wrap, .ant-modal-root"))
      .filter(el => el.offsetParent !== null); // visible only
    // lấy modal có bảng
    for (const m of modals.reverse()) {
      const scope = m.querySelector(".ant-table-wrapper");
      if (scope) return scope; // trả về wrapper để query tương đối
    }
    // fallback: vùng lớn nhất có bảng
    const wrapper = document.querySelector(".ant-table-wrapper");
    return wrapper || document;
  }

  // Tìm index cột theo tiêu đề (trong scope cụ thể)
  function getColumnIndexByHeaderText(scope, headerText) {
    const thead = scope.querySelector(SELECTORS.thead);
    if (!thead) return -1;
    // chỉ lấy hàng tiêu đề cuối cùng (tránh header gộp 2 tầng làm lệch index)
    const headerRows = Array.from(thead.querySelectorAll("tr"));
    const lastRow = headerRows[headerRows.length - 1];
    const ths = Array.from((lastRow || thead).querySelectorAll("th.ant-table-cell, th"));
    const norm = s => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
    const target = norm(headerText);
    // ưu tiên khớp chính xác, sau đó mới khớp chứa
    let idx = ths.findIndex(th => norm(th.innerText) === target);
    if (idx === -1) idx = ths.findIndex(th => norm(th.innerText).includes(target));
    return idx;
  }

  // Chụp giá trị tất cả input trong 1 dòng (trừ cột Ghi chú), theo VỊ TRÍ cột
  // (không dựa vào element vì React có thể tái sử dụng element cho dòng khác sau khi render lại)
  function snapshotRow(tr, idxGhiChu, headers) {
    const tds = Array.from(tr.querySelectorAll(":scope > td.ant-table-cell, :scope > td"));
    const cells = [];
    tds.forEach((td, colIdx) => {
      if (colIdx === idxGhiChu) return;
      td.querySelectorAll("input, textarea").forEach((el, k) => {
        cells.push({ colIdx, k, header: headers[colIdx] || `cột ${colIdx}`, value: el.value });
      });
    });
    const name = (tds[0]?.innerText || "").trim();
    return { name, cells };
  }

  // So sánh snapshot với trạng thái hiện tại của dòng (cùng vị trí). Trả về danh sách ô bị đổi kèm element hiện tại.
  function diffRow(tr, snap) {
    const tds = Array.from(tr.querySelectorAll(":scope > td.ant-table-cell, :scope > td"));
    const changed = [];
    for (const c of snap.cells) {
      const td = tds[c.colIdx];
      if (!td) continue;
      const el = td.querySelectorAll("input, textarea")[c.k];
      if (!el) continue;
      if (el.value !== c.value) changed.push({ row: snap.name, header: c.header, before: c.value, after: el.value, el });
    }
    return changed;
  }

  function getHeaderTexts(scope) {
    const thead = scope.querySelector(SELECTORS.thead);
    if (!thead) return [];
    const rowsH = Array.from(thead.querySelectorAll("tr"));
    const last = rowsH[rowsH.length - 1] || thead;
    return Array.from(last.querySelectorAll("th.ant-table-cell, th")).map(th => (th.innerText || "").replace(/\s+/g, " ").trim());
  }

  // Lấy text “Tấm nhỏ: …” từ ô Đơn giá tấm
  function extractTamNhoText(td) {
    if (!td) return null;
    const raw = td.innerText || "";
    const m = raw.match(/Tấm\s*nhỏ\s*:\s*([\d.,]+)/i);
    return m ? m[1] : null;
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const DELAY_BETWEEN_ROWS = 200; // ms, để React xử lý xong dòng này rồi mới sang dòng kế
  const DELAY_VERIFY = 500;       // ms, chờ app render xong rồi mới kiểm tra

  // Lấy props React gắn trên element (React 17+: __reactProps$xxx)
  function getReactProps(el) {
    if (window.__pgcForceDom) return null; // chỉ dùng khi thử nghiệm
    const key = Object.keys(el).find(k => k.startsWith("__reactProps$"));
    return key ? el[key] : null;
  }

  // Báo cho React biết giá trị mới.
  // Ưu tiên gọi THẲNG props.onChange của chính ô đó: không có sự kiện DOM nào bubble lên
  // hàng/bảng, nên các listener khác của app không bị kích hoạt.
  // Fallback: bắn đúng 1 sự kiện "input" (không change/blur/keydown).
  function notifyReact(el) {
    const props = getReactProps(el);
    if (props && typeof props.onChange === "function") {
      const fakeEvent = {
        type: "change",
        target: el,
        currentTarget: el,
        bubbles: false,
        nativeEvent: null,
        defaultPrevented: false,
        isDefaultPrevented: () => false,
        isPropagationStopped: () => false,
        preventDefault() {},
        stopPropagation() {},
        persist() {},
      };
      props.onChange(fakeEvent);
      return "react";
    }
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
    return "dom";
  }

  // Set value + báo React, không focus()
  function commitValue(el, payload) {
    setNativeValue(el, payload);
    return notifyReact(el);
  }

  // Ô này có phải ô số không? (không bao giờ ghi vào đây)
  function isNumericInput(el) {
    if (!el) return false;
    if (el.closest(".ant-input-number")) return true;
    const type = (el.getAttribute("type") || "").toLowerCase();
    if (type === "number") return true;
    const im = (el.getAttribute("inputmode") || "").toLowerCase();
    if (im === "numeric" || im === "decimal") return true;
    if (el.getAttribute("role") === "spinbutton") return true;
    if (el.classList.contains("autoNumeric") || el.dataset.autonumeric !== undefined) return true;
    return false;
  }

  // Set value qua native setter, không gọi focus() để không làm blur ô số đang được chọn
  function setNativeValue(input, payload) {
    const proto = input instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(input, payload);
    else input.value = payload;
  }

  // Xoá mọi đoạn "tấm nhỏ: ..." cũ (có hoặc không có ngoặc vuông) rồi ghép giá trị mới đúng 1 lần.
  // Phần ghi chú khác (nếu có) được giữ lại. Trả về null nếu không có gì thay đổi.
  const TAM_NHO_RE = /\s*\[?\s*tấm\s*nhỏ\s*:\s*[\d.,]+\s*\]?/gi;
  function buildNotePayload(prev, value) {
    const rest = (prev || "").replace(TAM_NHO_RE, " ").replace(/\s+/g, " ").trim();
    const payload = rest ? `${rest} [tấm nhỏ: ${value}]` : `tấm nhỏ: ${value}`;
    return payload === (prev || "").trim() ? null : payload;
  }

  // Ghi giá trị vào ô Ghi chú: input/textarea/affix-wrapper/Quill
  function setNoteValue(noteRootTd, value) {
    if (!noteRootTd) return false;

    // 1) input/textarea (kể cả trong .ant-input-affix-wrapper)
    let input = noteRootTd.querySelector("textarea.ant-input, textarea, .ant-input-affix-wrapper input[type='text'], input.ant-input[type='text'], input.ant-input:not([type])");
    if (input) {
      if (isNumericInput(input)) return false; // an toàn: không bao giờ ghi vào ô số
      const prev = input.value || "";
      const payload = buildNotePayload(prev, value);
      if (payload === null) return false; // đã đúng giá trị này rồi, không ghi lại
      commitValue(input, payload);
      return true;
    }

    // 2) Quill editor (contenteditable)
    const qlEditor = noteRootTd.querySelector(".ql-editor, [contenteditable='true']");
    if (qlEditor) {
      const prevText = qlEditor.innerText.trim();
      const payload = buildNotePayload(prevText, value);
      if (payload === null) return false; // đã đúng giá trị này rồi
      const qlContainer = qlEditor.closest(".ql-container, .ql-snow");
      const quill = qlContainer && (qlContainer.__quill || qlEditor.__quill || (window.Quill && window.Quill.find && window.Quill.find(qlEditor)));
      if (quill && quill.setText) {
        quill.setText(payload, "user");
      } else {
        // không focus(), không bắn change/blur
        qlEditor.innerHTML = payload.replace(/\n/g, "<br>");
        qlEditor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      }
      return true;
    }

    return false;
  }

  /******************** Main logic ********************/
  let running = false;

  async function pushAllRows() {
    if (running) { toast("Đang chạy, vui lòng đợi...", false); return 0; }
    running = true;
    try {
      return await pushAllRowsInner();
    } finally {
      running = false;
    }
  }

  async function pushAllRowsInner() {
    const scopeWrapper = getScope();
    const scope = scopeWrapper.matches?.(".ant-table-wrapper") ? scopeWrapper : scopeWrapper.querySelector(".ant-table-wrapper") || document;
    const table = scope.querySelector(SELECTORS.table);
    const tbody = scope.querySelector(SELECTORS.tbody);
    if (!table || !tbody) {
      toast("Không thấy bảng trong modal.", false);
      return 0;
    }

    const idxDonGiaTam = getColumnIndexByHeaderText(scope, "đơn giá tấm");
    const idxGhiChu    = getColumnIndexByHeaderText(scope, "ghi chú");

    if (idxDonGiaTam === -1 || idxGhiChu === -1) {
      toast("Không tìm thấy cột Đơn giá tấm hoặc Ghi chú.", false);
      return 0;
    }

    const headers = getHeaderTexts(scope);

    // Lưu lại ô đang focus để không làm mất focus / blur ô số người dùng đang sửa
    const active = document.activeElement;

    // Chụp TOÀN BỘ các dòng trước khi đụng vào bất cứ thứ gì
    const getRows = () => Array.from(tbody.querySelectorAll("tr.ant-table-row"));
    const rowsBefore = getRows();
    const snapshots = rowsBefore.map(tr => snapshotRow(tr, idxGhiChu, headers));

    let updated = 0;
    let mode = null;

    // Đẩy TUẦN TỰ từng dòng, nghỉ giữa các dòng để React xử lý xong state của dòng này
    // trước khi sang dòng kế (đẩy 3 dòng cùng 1 tick từng làm app trộn dữ liệu giữa các dòng).
    for (let i = 0; i < rowsBefore.length; i++) {
      const tr = getRows()[i]; // query lại vì app có thể đã render lại
      if (!tr) continue;
      const tds = Array.from(tr.querySelectorAll(":scope > td.ant-table-cell, :scope > td"));
      const tdDonGia = tds[idxDonGiaTam];
      const tdGhiChu = tds[idxGhiChu];

      const val = extractTamNhoText(tdDonGia);
      if (!val) continue;

      // Ô Ghi chú phải chứa ô nhập text, không phải ô số
      if (!tdGhiChu || tdGhiChu.querySelector(".ant-input-number, input[type='number'], [role='spinbutton']")) continue;

      const noteInput = tdGhiChu.querySelector("input, textarea");
      if (noteInput && mode === null) mode = getReactProps(noteInput)?.onChange ? "react" : "dom";

      if (setNoteValue(tdGhiChu, val)) {
        updated++;
        await sleep(DELAY_BETWEEN_ROWS);
      }
    }

    if (active && active !== document.activeElement && active.isConnected && typeof active.focus === "function") {
      try { active.focus({ preventScroll: true }); } catch (_) {}
    }

    console.info(`[Push tấm nhỏ] Đã đẩy ${updated} dòng (cách báo React: ${mode || "?"}).`);

    // Kiểm tra sau khi app render xong: có ô nào ngoài Ghi chú bị đổi không? (so theo vị trí cột)
    await sleep(DELAY_VERIFY);
    let changed = collectChanges(getRows(), snapshots);
    if (changed.length) {
      console.warn("[Push tấm nhỏ] Có ô ngoài Ghi chú bị thay đổi sau khi push, đang khôi phục:", changed.map(c => ({ row: c.row, cot: c.header, before: c.before, after: c.after })));
      // Khôi phục từng ô về giá trị cũ, tuần tự
      for (const c of changed) {
        if (!c.el.isConnected) continue;
        commitValue(c.el, c.before);
        await sleep(DELAY_BETWEEN_ROWS);
      }
      await sleep(DELAY_VERIFY);
      const still = collectChanges(getRows(), snapshots);
      if (still.length) {
        console.error("[Push tấm nhỏ] KHÔNG khôi phục được các ô sau:", still.map(c => ({ row: c.row, cot: c.header, before: c.before, after: c.after })));
        toast(`Cảnh báo: ${still.length} ô thông số bị đổi và không khôi phục được (xem Console).`, false);
      } else {
        console.info("[Push tấm nhỏ] Đã khôi phục xong các ô thông số.");
        toast(`Đã khôi phục ${changed.length} ô thông số bị app làm đổi.`);
      }
    }

    return updated;
  }

  function collectChanges(rows, snapshots) {
    const out = [];
    snapshots.forEach((snap, i) => {
      const tr = rows[i];
      if (!tr) return;
      out.push(...diffRow(tr, snap));
    });
    return out;
  }

  /******************** Giảm Quy cách (L) đi 5 cho mọi dòng ********************/
  const L_HEADER = "quy cách (l)";
  const L_STEP = 5;
  // Các cột người dùng nhập tay, không được đổi khi sửa L. Các ô khác (Mét tới, giá...) app được phép tính lại.
  const L_PROTECTED_HEADERS = ["khổ", "quy cách (w)", "số lượng tấm nhỏ", "out"];

  // L tối thiểu (mm) theo nhà cung cấp: nút Giảm L không bao giờ đưa L xuống dưới mức này.
  // Nhận biết NCC bằng tên ở ô "Nhà cung cấp" (không phân biệt dấu/hoa thường), hoặc mã NCC đứng đầu
  // mã giấy ở cột "Chất liệu" (vd "1834 | CL_N140/..." -> CL).
  const L_MIN_BY_SUPPLIER = [
    { name: "Chinh Long", nameKeys: ["chinh long"], codes: ["CL"], min: 600 },
  ];
  const SUPPLIER_LABEL = "Nhà cung cấp";
  const MATERIAL_HEADER = "chất liệu";

  const foldText = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").replace(/\s+/g, " ").trim().toLowerCase();

  // Tên NCC đang chọn trong form (chuỗi rỗng nếu chưa chọn / không thấy ô)
  function currentSupplierName() {
    const select = findFieldByLabel(SUPPLIER_LABEL, ".ant-select");
    const item = select && select.querySelector(".ant-select-selection-item");
    return item ? (item.getAttribute("title") || item.textContent || "").trim() : "";
  }

  // Mã NCC của 1 dòng lấy từ cột Chất liệu: "487 | YFY_N120/X90/..." -> "YFY"
  function rowSupplierCode(td) {
    const m = ((td && td.innerText) || "").match(/(?:^|\|)\s*([A-Za-z0-9]+)_/);
    return m ? m[1].toUpperCase() : "";
  }

  // Quy tắc L tối thiểu áp cho 1 dòng (null nếu không có)
  function minRuleFor(supplierName, materialTd) {
    const folded = foldText(supplierName);
    const code = rowSupplierCode(materialTd);
    return L_MIN_BY_SUPPLIER.find(r =>
      (folded && r.nameKeys.some(k => folded.includes(k))) || (code && r.codes.includes(code))
    ) || null;
  }

  // Đọc số theo kiểu hiển thị của CRM: "1.235" (chấm ngăn nghìn), "2.050,41", "675"; cũng hiểu "1,235" và "1235.5".
  // Trả về { value, group, dec, decimals } hoặc null nếu không phải số.
  function parseDisplayNumber(str) {
    const t = (str || "").trim();
    if (!t) return null;
    let m;
    if ((m = t.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/))) return { value: Number(m[1].replace(/\./g, "") + (m[2] ? "." + m[2] : "")), group: ".", dec: ",", decimals: (m[2] || "").length };
    if ((m = t.match(/^(\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/))) return { value: Number(m[1].replace(/,/g, "") + (m[2] ? "." + m[2] : "")), group: ",", dec: ".", decimals: (m[2] || "").length };
    if ((m = t.match(/^(\d+),(\d+)$/))) return { value: Number(m[1] + "." + m[2]), group: "", dec: ",", decimals: m[2].length };
    if ((m = t.match(/^(\d+)(?:\.(\d+))?$/))) return { value: Number(t), group: "", dec: ".", decimals: (m[2] || "").length };
    return null;
  }

  // Ghi số theo đúng kiểu của giá trị gốc (cùng dấu ngăn nghìn, cùng số chữ số thập phân)
  function formatDisplayNumber(value, like) {
    const fixed = value.toFixed(like.decimals);
    let [int, frac] = fixed.split(".");
    if (like.group) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, like.group);
    return frac ? int + like.dec + frac : int;
  }

  function findTableWrapperWithHeader(headerText) {
    const wrappers = Array.from(document.querySelectorAll(".ant-table-wrapper"))
      .filter(w => w.offsetParent !== null && getColumnIndexByHeaderText(w, headerText) !== -1);
    return wrappers.length ? wrappers[wrappers.length - 1] : null; // modal mở sau cùng nằm sau trong DOM
  }

  async function decreaseL() {
    if (running) { toast("Đang chạy, vui lòng đợi...", false); return; }
    running = true;
    try {
      await decreaseLInner();
    } catch (e) {
      console.error("[Push tấm nhỏ] Lỗi khi giảm L:", e);
      toast("Lỗi khi giảm L (xem Console).", false);
    } finally {
      running = false;
    }
  }

  async function decreaseLInner() {
    const scope = findTableWrapperWithHeader(L_HEADER);
    const tbody = scope && scope.querySelector(SELECTORS.tbody);
    if (!scope || !tbody) { toast("Không thấy bảng có cột Quy cách (L).", false); return; }
    const idxL = getColumnIndexByHeaderText(scope, L_HEADER);
    const headers = getHeaderTexts(scope);
    const normH = s => (s || "").replace(/\s+/g, " ").trim().toLowerCase();

    const getRows = () => Array.from(tbody.querySelectorAll("tr.ant-table-row"));
    const cellsOf = tr => Array.from(tr.querySelectorAll(":scope > td.ant-table-cell, :scope > td"));
    const lInput = tr => { const td = tr && cellsOf(tr)[idxL]; return td ? td.querySelector("input") : null; };

    // Chụp toàn bộ + lập kế hoạch TRƯỚC khi sửa bất cứ ô nào
    const rowsBefore = getRows();
    const snapshots = rowsBefore.map(tr => snapshotRow(tr, idxL, headers));
    const supplierName = currentSupplierName();
    const idxMaterial = getColumnIndexByHeaderText(scope, MATERIAL_HEADER);
    const atMin = [];   // dòng đã ở (hoặc dưới) mức tối thiểu của NCC -> giữ nguyên
    const plan = rowsBefore.map((tr, i) => {
      const input = lInput(tr);
      if (!input || input.disabled || input.readOnly) return null;
      const num = parseDisplayNumber(input.value);
      if (!num) return null;
      const rule = minRuleFor(supplierName, idxMaterial === -1 ? null : cellsOf(tr)[idxMaterial]);
      // NCC có L tối thiểu: đúng mức tối thiểu -> giữ nguyên; dưới mức -> NÂNG lên đúng mức tối thiểu
      if (rule && num.value === rule.min) { atMin.push({ dong: i + 1, L: input.value, ncc: rule.name, toiThieu: rule.min }); return null; }
      if (rule && num.value < rule.min) return { i, before: input.value, expected: rule.min, text: formatDisplayNumber(rule.min, num), raised: true, rule };
      if (!(num.value - L_STEP > 0)) return null;
      const expected = rule ? Math.max(num.value - L_STEP, rule.min) : num.value - L_STEP;
      return { i, before: input.value, expected, text: formatDisplayNumber(expected, num), clamped: !!rule && expected !== num.value - L_STEP, rule };
    }).filter(Boolean);
    const minNote = () => {
      const clamped = plan.filter(p => p.clamped);
      const raised = plan.filter(p => p.raised);
      const rule = (clamped[0] && clamped[0].rule) || (raised[0] && raised[0].rule) || L_MIN_BY_SUPPLIER.find(r => atMin.some(a => a.ncc === r.name));
      if (!rule) return "";
      return (clamped.length ? ` ${clamped.length} dòng chỉ giảm tới ${rule.min}.` : "")
        + (raised.length ? ` ${raised.length} dòng dưới ${rule.min} được nâng lên ${rule.min}.` : "")
        + (atMin.length ? ` ${atMin.length} dòng giữ nguyên vì L đã bằng mức tối thiểu ${rule.min}.` : "")
        + ` (${rule.name}: L tối thiểu ${rule.min})`;
    };
    if (atMin.length) console.info("[Push tấm nhỏ] Giảm L: giữ nguyên các dòng đã ở mức tối thiểu:", atMin);
    if (!plan.length) { toast(atMin.length ? "Không giảm dòng nào." + minNote() : "Không có dòng nào để giảm L.", false); return; }

    const active = document.activeElement;
    const currentOk = p => { const n = parseDisplayNumber(lInput(getRows()[p.i])?.value); return !!n && Math.abs(n.value - p.expected) < 1e-9; };

    // Sửa TUẦN TỰ từng dòng, nghỉ giữa các dòng (sửa nhiều dòng cùng lúc từng làm app trộn dữ liệu giữa các dòng)
    for (const p of plan) {
      const input = lInput(getRows()[p.i]);
      if (!input || input.value !== p.before) { p.skipped = true; continue; } // bảng đã đổi trong lúc chạy -> bỏ qua dòng này
      commitValue(input, p.text);
      await sleep(DELAY_BETWEEN_ROWS);
    }
    await sleep(DELAY_VERIFY);

    // Dòng nào app chưa nhận -> thử lại 1 lần
    for (const p of plan) {
      if (p.skipped || currentOk(p)) continue;
      const input = lInput(getRows()[p.i]);
      if (!input) continue;
      commitValue(input, p.text);
      await sleep(DELAY_BETWEEN_ROWS);
    }

    // Các cột nhập tay khác (Khổ, W, Số lượng, OUT) không được đổi -> nếu app làm đổi thì khôi phục
    await sleep(DELAY_VERIFY);
    const isProtected = c => L_PROTECTED_HEADERS.includes(normH(c.header));
    const changed = collectChanges(getRows(), snapshots).filter(isProtected);
    if (changed.length) {
      console.warn("[Push tấm nhỏ] Giảm L làm đổi ô khác, đang khôi phục:", changed.map(c => ({ row: c.row, cot: c.header, before: c.before, after: c.after })));
      for (const c of changed) {
        if (!c.el.isConnected) continue;
        commitValue(c.el, c.before);
        await sleep(DELAY_BETWEEN_ROWS);
      }
      await sleep(DELAY_VERIFY);
    }

    if (active && active !== document.activeElement && active.isConnected && typeof active.focus === "function") {
      try { active.focus({ preventScroll: true }); } catch (_) {}
    }

    const done = plan.filter(p => !p.skipped && currentOk(p));
    const failed = plan.filter(p => !done.includes(p));
    const stillChanged = collectChanges(getRows(), snapshots).filter(isProtected);
    console.info("[Push tấm nhỏ] Giảm L:", plan.map(p => ({ dong: p.i + 1, truoc: p.before, mongMuon: p.text, hienTai: lInput(getRows()[p.i])?.value })));
    if (failed.length || stillChanged.length) {
      if (stillChanged.length) console.error("[Push tấm nhỏ] Không khôi phục được các ô:", stillChanged.map(c => ({ row: c.row, cot: c.header, before: c.before, after: c.after })));
      toast(`Giảm L: xong ${done.length}/${plan.length} dòng` + (failed.length ? `, ${failed.length} dòng chưa đổi` : "") + (stillChanged.length ? `, ${stillChanged.length} ô khác bị đổi` : "") + " (xem Console)." + minNote(), false);
    } else {
      toast(`Đã cập nhật L cho ${done.length} dòng.` + minNote());
    }
  }

  /******************** Tự điền mặc định cho form "Tạo PO" ********************/
  // Chỉ điền ô đang TRỐNG, không bao giờ đè lên giá trị người dùng đã nhập/chọn.
  const PO_DEFAULTS = {
    dienGiai: { label: "Diễn giải", value: "Đặt hàng" },
    dieuKhoan: { label: "Điều khoản thanh toán", value: "Được công nợ theo hợp đồng" },
    ngayGiao: { label: "Ngày giao hàng", plusDays: 4 }, // ngày hiện tại + 4 ngày
    ngayPO: { label: "Ngày PO" }, // chỉ dùng để dò định dạng ngày
  };
  const PO_AUTOFILL_DELAY = 700; // ms, chờ form của modal nạp xong dữ liệu

  const normLabel = s => (s || "").replace(/[*:]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

  async function waitFor(fn, timeout = 1500, step = 50) {
    const t0 = Date.now();
    for (;;) {
      const r = fn();
      if (r) return r;
      if (Date.now() - t0 > timeout) return null;
      await sleep(step);
    }
  }

  function fireMouse(el, type) {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  }

  function fireKey(el, key, keyCode) {
    el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, code: key, keyCode, which: keyCode }));
  }

  // Tìm control (input/select/picker) của ô có nhãn labelText: đi từ nhãn lên tổ tiên gần nhất có chứa control,
  // dừng lại nếu tổ tiên đó đã bao nhiều ô khác (tránh lấy nhầm control của ô bên cạnh).
  function findFieldByLabel(labelText, controlSelector) {
    const target = normLabel(labelText);
    let labels = Array.from(document.querySelectorAll("label"))
      .filter(el => el.offsetParent !== null && normLabel(el.textContent) === target);
    if (!labels.length) {
      labels = Array.from(document.querySelectorAll("span, div, p, b, strong"))
        .filter(el => el.childElementCount === 0 && el.offsetParent !== null && normLabel(el.textContent) === target);
    }
    for (const lb of labels.reverse()) { // modal mở sau cùng nằm sau trong DOM
      let node = lb;
      for (let i = 0; i < 5; i++) {
        node = node.parentElement;
        if (!node) break;
        if (node.querySelectorAll("label").length > 1 || node.querySelectorAll(".ant-form-item").length > 1) break;
        const control = node.querySelector(controlSelector);
        if (control) return control;
      }
    }
    return null;
  }

  // "ok" = đã điền, "skip" = đã có giá trị / bị khoá, "missing" = không thấy ô, "fail" = thấy ô nhưng không điền được
  function fillTextDefault(labelText, value) {
    const el = findFieldByLabel(labelText, "input:not(.ant-select-selection-search-input):not([type='hidden']), textarea");
    if (!el) return "missing";
    if (el.disabled || el.readOnly || el.closest(".ant-picker, .ant-select, .ant-input-number")) return "skip";
    if ((el.value || "").trim()) return "skip";
    commitValue(el, value);
    return "ok";
  }

  function visibleDropdowns(cls) {
    return Array.from(document.querySelectorAll("." + cls))
      .filter(d => !d.classList.contains(cls + "-hidden") && d.getClientRects().length > 0);
  }

  // Đóng dropdown còn mở mà KHÔNG dùng phím Escape: Escape lan lên popup "Tạo PO" và đóng luôn cả popup.
  // Chờ dropdown tự đóng (đang chạy hiệu ứng); nếu vẫn còn thì giả lập bấm chuột ra ngoài (mousedown trên body,
  // popup không phản ứng với sự kiện này).
  async function closeDropdowns(cls) {
    const gone = () => visibleDropdowns(cls).length === 0;
    if (await waitFor(gone, 600)) return;
    fireMouse(document.body, "mousedown");
    fireMouse(document.body, "mouseup");
    await waitFor(gone, 600);
  }

  async function fillSelectDefault(labelText, optionText) {
    const select = findFieldByLabel(labelText, ".ant-select");
    if (!select) return "missing";
    if (select.classList.contains("ant-select-disabled")) return "skip";
    if (select.querySelector(".ant-select-selection-item")) return "skip"; // đã chọn rồi

    const selector = select.querySelector(".ant-select-selector") || select;
    const input = select.querySelector("input");
    const target = normLabel(optionText);
    const findOption = () => {
      const listId = input && (input.getAttribute("aria-controls") || input.getAttribute("aria-owns"));
      let dds = visibleDropdowns("ant-select-dropdown");
      if (listId) {
        const own = dds.filter(d => d.querySelector("#" + CSS.escape(listId)));
        if (own.length) dds = own;
      }
      for (const dd of dds) {
        const opts = Array.from(dd.querySelectorAll(".ant-select-item-option:not(.ant-select-item-option-disabled)"));
        const hit = opts.find(o => normLabel(o.getAttribute("title") || o.textContent) === target)
          || opts.find(o => normLabel(o.textContent).includes(target));
        if (hit) return hit;
      }
      return null;
    };

    fireMouse(selector, "mousedown"); // AntD mở dropdown ở mousedown
    let option = await waitFor(findOption, 500);
    if (!option) { // một số phiên bản mở ở click
      fireMouse(selector, "mouseup");
      fireMouse(selector, "click");
      option = await waitFor(findOption, 1500);
    }
    if (option) {
      fireMouse(option, "click");
      if (await waitFor(() => select.querySelector(".ant-select-selection-item"), 1000)) return "ok";
    }
    // không chọn được -> đóng dropdown lại cho gọn
    await closeDropdowns("ant-select-dropdown");
    return "fail";
  }

  function isoDate(d) {
    const p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  // Dò định dạng ngày từ ô "Ngày PO" (vd 03/12/2026); mặc định DD/MM/YYYY
  function formatDateLikeForm(d) {
    const p = n => String(n).padStart(2, "0");
    const sample = (findFieldByLabel(PO_DEFAULTS.ngayPO.label, ".ant-picker input")?.value || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(sample)) return isoDate(d);
    const sep = (sample.match(/^\d{2}([-/.])\d{2}\1\d{4}$/) || [])[1] || "/";
    return [p(d.getDate()), p(d.getMonth() + 1), d.getFullYear()].join(sep);
  }

  async function fillDateDefault(labelText, plusDays) {
    const picker = findFieldByLabel(labelText, ".ant-picker");
    if (!picker) return "missing";
    const input = picker.querySelector("input");
    if (!input || input.disabled || picker.classList.contains("ant-picker-disabled")) return "skip";
    if ((input.value || "").trim()) return "skip"; // đã chọn ngày rồi

    const date = new Date();
    date.setDate(date.getDate() + plusDays);
    const iso = isoDate(date);
    const hasValue = () => (input.value || "").trim();

    // Cách 1: mở lịch rồi bấm đúng ô ngày (ô ngày của AntD có title="YYYY-MM-DD")
    input.focus();
    fireMouse(input, "mousedown");
    fireMouse(input, "mouseup");
    fireMouse(input, "click");
    const cell = await waitFor(() => {
      for (const dd of visibleDropdowns("ant-picker-dropdown")) {
        const td = dd.querySelector(`td[title="${iso}"]:not(.ant-picker-cell-disabled)`);
        if (td) return td;
      }
      return null;
    }, 1500);
    if (cell) {
      fireMouse(cell, "click");
      await waitFor(hasValue, 1000);
    }

    // Cách 2: gõ thẳng ngày vào ô rồi Enter
    if (!hasValue()) {
      setNativeValue(input, formatDateLikeForm(date));
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
      await sleep(50);
      fireKey(input, "Enter", 13);
      await waitFor(hasValue, 600);
    }

    const ok = !!hasValue();
    input.blur();
    await closeDropdowns("ant-picker-dropdown");
    return ok ? "ok" : "fail";
  }

  let poDefaultsRunning = false;
  async function applyPoDefaults({ silent = false } = {}) {
    if (poDefaultsRunning) return;
    poDefaultsRunning = true;
    try {
      const results = [];
      // tuần tự từng ô để dropdown của ô này đóng xong rồi mới mở ô kế
      results.push([PO_DEFAULTS.dienGiai.label, fillTextDefault(PO_DEFAULTS.dienGiai.label, PO_DEFAULTS.dienGiai.value)]);
      results.push([PO_DEFAULTS.dieuKhoan.label, await fillSelectDefault(PO_DEFAULTS.dieuKhoan.label, PO_DEFAULTS.dieuKhoan.value)]);
      await sleep(150);
      results.push([PO_DEFAULTS.ngayGiao.label, await fillDateDefault(PO_DEFAULTS.ngayGiao.label, PO_DEFAULTS.ngayGiao.plusDays)]);

      const filled = results.filter(r => r[1] === "ok").map(r => r[0]);
      const failed = results.filter(r => r[1] === "fail").map(r => r[0]);
      console.info("[Push tấm nhỏ] Điền mặc định form PO:", Object.fromEntries(results));
      if (failed.length) toast(`Không tự điền được: ${failed.join(", ")}.`, false);
      else if (filled.length && !silent) toast(`Đã điền mặc định: ${filled.join(", ")}.`);
    } catch (e) {
      console.error("[Push tấm nhỏ] Lỗi khi điền mặc định form PO:", e);
    } finally {
      poDefaultsRunning = false;
    }
  }

  // Mỗi lần modal "Tạo PO" mở (nút trong thanh công cụ được chèn mới) -> tự điền 1 lần
  let poDefaultsTimer = null;
  function schedulePoDefaults() {
    clearTimeout(poDefaultsTimer);
    poDefaultsTimer = setTimeout(() => applyPoDefaults(), PO_AUTOFILL_DELAY);
  }

  /******************** UI helpers ********************/
  // Trang có bảng với đủ 2 cột "Đơn giá tấm" và "Ghi chú" đang hiển thị không?
  function hasTargetTable() {
    const wrappers = Array.from(document.querySelectorAll(".ant-table-wrapper"))
      .filter(w => w.offsetParent !== null);
    return wrappers.some(w =>
      getColumnIndexByHeaderText(w, "đơn giá tấm") !== -1 &&
      getColumnIndexByHeaderText(w, "ghi chú") !== -1
    );
  }

  function ensureFloatingButton() {
    let btn = document.getElementById("push-tam-nho-btn");
    if (btn) {
      // Chỉ hiện nút nổi khi: có bảng mục tiêu (modal đang mở) VÀ chưa có nút trong thanh công cụ
      const show = hasTargetTable() && !document.getElementById("push-tam-nho-inline");
      btn.style.display = show ? "" : "none";
      return;
    }
    btn = document.createElement("button");
    btn.style.display = "none"; // mặc định ẩn, lần ensure kế tiếp sẽ quyết định
    btn.id = "push-tam-nho-btn";
    btn.type = "button";
    btn.textContent = "Push giá tấm nhỏ → Ghi chú";
    Object.assign(btn.style, {
      position: "fixed",
      zIndex: 99999,
      top: "16px",
      right: "16px",
      padding: "10px 14px",
      borderRadius: "10px",
      border: "none",
      fontWeight: "600",
      boxShadow: "0 6px 20px rgba(0,0,0,.15)",
      background: "#1677ff",
      color: "#fff",
      cursor: "grab",
      userSelect: "none",
      touchAction: "none",
      whiteSpace: "nowrap"
    });
    btn.title = "Alt+J để chạy nhanh. Kéo để di chuyển.";
    restoreFloatingPosition(btn);
    makeDraggable(btn, () => {
      pushAllRows().then(count => toast(`Đã đẩy “Tấm nhỏ” vào Ghi chú cho ${count} dòng.`));
    });
    document.body.appendChild(btn);
    ensureFloatingButton(); // quyết định hiện/ẩn ngay
  }

  /******************** Nút nổi: kéo thả + nhớ vị trí ********************/
  const POS_KEY = "pushTamNho.floatingPos";

  function restoreFloatingPosition(btn) {
    try {
      const pos = JSON.parse(localStorage.getItem(POS_KEY) || "null");
      if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
        btn.style.right = "auto";
        btn.style.left = `${pos.left}px`;
        btn.style.top = `${pos.top}px`;
        // đảm bảo không nằm ngoài màn hình (vd. đổi độ phân giải)
        requestAnimationFrame(() => clampIntoViewport(btn));
      }
    } catch (_) {}
  }

  function clampIntoViewport(btn) {
    const r = btn.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - r.width);
    const maxTop = Math.max(0, window.innerHeight - r.height);
    const left = Math.min(Math.max(0, r.left), maxLeft);
    const top = Math.min(Math.max(0, r.top), maxTop);
    btn.style.right = "auto";
    btn.style.left = `${left}px`;
    btn.style.top = `${top}px`;
    return { left, top };
  }

  // Kéo bằng chuột/cảm ứng; chỉ coi là click khi di chuyển < 5px
  function makeDraggable(btn, onClick) {
    let startX = 0, startY = 0, originLeft = 0, originTop = 0, dragging = false, moved = false;

    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const r = btn.getBoundingClientRect();
      startX = e.clientX; startY = e.clientY;
      originLeft = r.left; originTop = r.top;
      dragging = true; moved = false;
      btn.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    btn.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      btn.style.cursor = "grabbing";
      btn.style.right = "auto";
      btn.style.left = `${originLeft + dx}px`;
      btn.style.top = `${originTop + dy}px`;
    });

    const finish = (e) => {
      if (!dragging) return;
      dragging = false;
      btn.style.cursor = "grab";
      try { btn.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) {
        const pos = clampIntoViewport(btn);
        try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (_) {}
      } else {
        onClick();
      }
    };
    btn.addEventListener("pointerup", finish);
    btn.addEventListener("pointercancel", finish);
    // chặn click mặc định (đã xử lý ở pointerup)
    btn.addEventListener("click", (e) => e.preventDefault());

    window.addEventListener("resize", () => clampIntoViewport(btn));
  }

  /******************** Nút trong thanh công cụ của modal (cạnh "Tạo BID") ********************/
  const INLINE_ANCHORS = ["tạo bid", "sắp xếp", "load giấy tấm"];

  function findToolbarAnchor() {
    const norm = s => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
    const buttons = Array.from(document.querySelectorAll("button"))
      .filter(b => b.offsetParent !== null && b.id !== "push-tam-nho-inline" && b.id !== "push-tam-nho-btn" && b.id !== "push-tam-nho-giam-l");
    for (const label of INLINE_ANCHORS) {
      // lấy nút cuối cùng (modal mở sau cùng nằm sau trong DOM)
      const found = buttons.filter(b => norm(b.innerText) === label);
      if (found.length) return found[found.length - 1];
    }
    return null;
  }

  function ensureInlineButton() {
    const existing = document.getElementById("push-tam-nho-inline");
    const existingL = document.getElementById("push-tam-nho-giam-l");
    const anchor = findToolbarAnchor();
    if (!anchor) {
      if (existing) existing.remove();
      if (existingL) existingL.remove();
      return;
    }
    // đã có đủ 2 nút và vẫn nằm cạnh anchor → giữ nguyên
    if (existing && existingL && existing.parentNode === anchor.parentNode && existingL.parentNode === anchor.parentNode) return;
    if (existing) existing.remove();
    if (existingL) existingL.remove();

    const btn = document.createElement("button");
    btn.id = "push-tam-nho-inline";
    btn.type = "button"; // tránh submit form của modal
    btn.className = anchor.className; // copy style AntD của nút bên cạnh
    btn.style.marginLeft = "8px";
    btn.title = "Alt+J để chạy nhanh";
    const span = document.createElement("span");
    span.textContent = "Push giá tấm nhỏ → Ghi chú";
    btn.appendChild(span);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      // điền nốt các ô mặc định còn trống (nếu có) rồi mới đẩy ghi chú
      applyPoDefaults({ silent: true })
        .then(() => pushAllRows())
        .then(count => toast(`Đã đẩy “Tấm nhỏ” vào Ghi chú cho ${count} dòng.`));
    });
    anchor.insertAdjacentElement("afterend", btn);

    // Nút "Giảm L xuống 5": trừ 5 ở cột Quy cách (L) của mọi dòng
    const btnL = document.createElement("button");
    btnL.id = "push-tam-nho-giam-l";
    btnL.type = "button";
    btnL.className = anchor.className;
    btnL.style.marginLeft = "8px";
    btnL.title = `Trừ ${L_STEP} ở cột Quy cách (L) của mọi dòng. Mỗi lần bấm trừ thêm ${L_STEP}. `
      + L_MIN_BY_SUPPLIER.map(r => `${r.name}: L không xuống dưới ${r.min}, L dưới ${r.min} được nâng lên ${r.min}.`).join(" ");
    const spanL = document.createElement("span");
    spanL.textContent = `Giảm L xuống ${L_STEP}`;
    btnL.appendChild(spanL);
    btnL.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      decreaseL();
    });
    btn.insertAdjacentElement("afterend", btnL);

    // modal vừa mở (chưa có nút nào) -> tự điền Diễn giải, Điều khoản thanh toán, Ngày giao hàng
    if (!existing) schedulePoDefaults();
  }

  function toast(msg, ok = true) {
    const d = document.createElement("div");
    d.textContent = msg;
    Object.assign(d.style, {
      position: "fixed",
      zIndex: 99999,
      bottom: "16px",
      right: "16px",
      padding: "10px 12px",
      background: ok ? "rgba(24,144,255,.95)" : "rgba(245,34,45,.95)",
      color: "#fff",
      borderRadius: "8px",
      boxShadow: "0 6px 20px rgba(0,0,0,.18)",
      maxWidth: "60vw",
      fontWeight: "600"
    });
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2500);
  }

  function bindHotkeys() {
    window.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        pushAllRows().then(count => toast(`Đã đẩy “Tấm nhỏ” cho ${count} dòng.`));
      }
    });
  }

  // Gom nhiều mutation liên tiếp lại, chỉ chạy 1 lần mỗi ~60ms.
  // Dùng setTimeout thay vì requestAnimationFrame: rAF bị tạm dừng khi tab chạy nền / không được vẽ.
  let scheduled = false;
  function ensureButtons() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      ensureInlineButton();
      ensureFloatingButton();
    }, 60);
  }

  function installObserver() {
    const obs = new MutationObserver(ensureButtons);
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  function init() {
    ensureInlineButton();
    ensureFloatingButton();
    bindHotkeys();
    installObserver();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

})();
