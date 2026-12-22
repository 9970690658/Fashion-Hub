/* Employee dashboard (employee.html) */
(async function () {
  const NAV = [
    { id: "dashboard", label: "Dashboard", icon: "home" }, { id: "leads", label: "My leads", icon: "phone" },
    { id: "sales", label: "My sales", icon: "rupee" }, { id: "attendance", label: "Attendance", icon: "clock" }, { id: "profile", label: "Profile", icon: "user" }
  ];
  let me, S, tab = "call", q = "";

  async function logout() { await Store.auth.logout("employee"); location.replace("index.html"); }
  function view(page, title, sub, body, actions = "") {
    shell({ brandSub: "Employee panel", nav: NAV, active: page, user: { name: me.name, sub: `Office ${time12(S.officeStart)} – ${time12(S.officeEnd)}` }, title, sub, actions, body, onLogout: logout });
  }
  const sumSales = (a, f) => a.filter(f).reduce((n, x) => n + x.amount, 0);
  const sumComm = (a, f) => a.filter(f).reduce((n, x) => n + x.commission, 0);

  async function route() {
    me = await Store.auth.current("employee");
    if (!me) { location.replace("index.html"); return; }
    Store.attendance.touch(me.id);
    S = await Store.settings.get();
    const page = (location.hash.replace(/^#\//, "") || "dashboard").split("/")[0];
    try { await ({ dashboard, leads, sales, attendance, profile }[page] || dashboard)(); } catch (e) { fail(e); }
  }

  /* ---------- dashboard ---------- */
  async function dashboard() {
    const [all, sl, att] = await Promise.all([Store.leads.list({ employeeId: me.id, order: "asc" }), Store.sales.list({ employeeId: me.id }), Store.attendance.forEmployee(me.id, 1)]);
    const act = all.filter(l => l.status !== "sold"), today = ymd(), month = today.slice(0, 7);
    const toCall = act.filter(l => l.status === "new" || l.status === "no_answer"), follow = act.filter(l => l.status === "followup");
    const due = follow.filter(l => l.followUpDate && l.followUpDate <= today), interested = act.filter(l => l.status === "interested");
    const newToday = act.filter(l => l.assignedOn === today).length, a = att[0];
    const inMonth = s => (s.confirmedAt || s.createdAt).slice(0, 7) === month;
    const body = `
      ${newToday ? `<div class="notice ok">${newToday} new leads were given to you today. Open <a href="#/leads">My leads</a> and start calling.</div>` : ""}
      ${panel("Today's attendance", `<div class="attendance-hero">
          <div><div class="muted small">Checked in</div><div class="big">${fmtTime(a.first)}</div></div>
          <div><div class="muted small">Time worked today</div><div class="big">${fmtDur(a.workedMs)}</div></div>
          <div><div class="muted small">Status</div><div>${pill(a.status)} ${a.late && a.status === "working" ? pill("late") : ""}</div></div>
          <div class="muted small grow">Office time ${time12(S.officeStart)} – ${time12(S.officeEnd)} · Lunch break ${time12(S.lunchStart)} – ${time12(S.lunchEnd)}.<br>Your login time is recorded automatically. Please press Logout when you leave.</div></div>`)}
      <div class="stats">
        ${stat("Leads to call", toCall.length, "New + not answered")}
        ${stat("Follow-ups", follow.length, `${due.length} due today or overdue`)}
        ${stat("Interested customers", interested.length, "Waiting for admin to confirm")}
        ${stat("Sales this month", money(sumSales(sl, s => s.status === "confirmed" && inMonth(s))), "Payment confirmed")}
        ${stat("Commission earned", money(sumComm(sl, s => s.status === "confirmed")), `${S.commissionPct}% of confirmed sales`, "accent")}
        ${stat("Waiting for payment", money(sumSales(sl, s => s.status === "pending")), "Commission added after payment")}
      </div>
      <div class="cols">
        ${panel("Follow-ups to do", due.length ? table(["Business", "Phone", "Date", ""], due.slice(0, 8).map(l => [`<strong>${esc(l.business)}</strong>`, fmtPhone(l.phone), fmtDate(l.followUpDate), `<a class="btn sm" href="tel:${esc(l.phone)}">Call</a>`])) : `<div class="empty">No follow-ups due. Good going!</div>`, `<a href="#/leads" class="small">Open all leads</a>`)}
        ${panel("Latest sales", sl.length ? table(["Customer", "Amount", "Status"], sl.slice(0, 5).map(s => [esc(s.customer || "–"), money(s.amount), pill(s.status === "pending" ? "sale_pending" : "confirmed")])) : `<div class="empty">Your sales will appear here.</div>`, `<a href="#/sales" class="small">View all</a>`)}
      </div>`;
    view("dashboard", `Hello, ${me.name.split(" ")[0]}`, new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }), body);
  }

  /* ---------- leads ---------- */
  const TABS = { call: ["To call", l => l.status === "new" || l.status === "no_answer"], followup: ["Follow-up", l => l.status === "followup"], interested: ["Interested", l => l.status === "interested"], not_interested: ["Not interested", l => l.status === "not_interested"] };
  async function leads() {
    const all = (await Store.leads.list({ employeeId: me.id, order: "asc" })).filter(l => l.status !== "sold");
    const body = `<div class="tabs">${Object.entries(TABS).map(([k, [n, f]]) => `<button class="tab ${tab === k ? "active" : ""}" data-tab="${k}">${n}<b>${all.filter(f).length}</b></button>`).join("")}</div>
      <div class="filters"><input class="input" id="search" placeholder="Search name or number" value="${esc(q)}"></div><div id="list"></div>`;
    view("leads", "My leads", "Call, then update the result of each call.", body);
    const draw = () => {
      let a = all.filter(TABS[tab][1]);
      if (q) a = a.filter(l => (l.business + l.phone + (l.note || "")).toLowerCase().includes(q.toLowerCase()));
      if (tab === "followup") a.sort((x, y) => (x.followUpDate || "9").localeCompare(y.followUpDate || "9"));
      $("#list").innerHTML = a.length ? `<div class="lead-grid">${a.map(leadCard).join("")}</div>` : `<div class="panel empty">No leads in this list.</div>`;
    };
    draw();
    $$("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; leads(); });
    $("#search").oninput = e => { q = e.target.value; draw(); };
    $("#list").onclick = async e => {
      const b = e.target.closest("[data-a]"); if (!b) return;
      const id = b.dataset.id, l = all.find(x => x.id === id), act = b.dataset.a;
      if (act === "copy") return copyText(l.phone);
      if (act === "no_answer" || act === "not_interested") { await Store.leads.update(id, { status: act }); toast("Updated"); return leads(); }
      if (act === "note") return noteModal(l);
      if (act === "followup" || act === "interested") return statusModal(l, act);
    };
  }
  function leadCard(l) {
    const iv = l.status === "interested";
    return `<article class="lead-card"><div class="between" style="align-items:flex-start"><div><h3>${esc(l.business)}</h3><div class="lc-phone">${esc(fmtPhone(l.phone))}</div></div>${pill(l.status)}</div>
      ${l.info ? `<div class="info">${esc(l.info)}</div>` : ""}
      ${l.followUpDate && l.status === "followup" ? `<div class="small"><strong>Follow-up on ${fmtDate(l.followUpDate)}</strong></div>` : ""}
      ${l.note ? `<div class="note">${esc(l.note)}</div>` : ""}
      ${iv ? `<div class="small muted">Waiting for the admin to confirm the deal.</div>` : ""}
      <div class="lc-actions"><a class="btn callbtn" href="tel:${esc(l.phone)}">${ico("phone", 16)} Call</a><button class="btn ghost" data-a="copy" data-id="${l.id}">${ico("copy", 16)} Copy</button></div>
      <div class="lc-status">${iv ? "" : `<button class="btn sm soft" data-a="no_answer" data-id="${l.id}">No answer</button><button class="btn sm soft" data-a="followup" data-id="${l.id}">Follow-up</button><button class="btn sm good" data-a="interested" data-id="${l.id}">Interested</button><button class="btn sm danger" data-a="not_interested" data-id="${l.id}">Not interested</button>`}<button class="btn sm ghost" data-a="note" data-id="${l.id}">Add note</button></div></article>`;
  }
  function statusModal(l, kind) {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const fu = kind === "followup";
    const b = modal(fu ? "Set follow-up" : "Mark as interested", `<p class="muted">${esc(l.business)} · ${esc(fmtPhone(l.phone))}</p><form id="sf">
      ${fu ? `<div class="field"><label>Call again on</label><input type="date" name="date" required min="${ymd()}" value="${tomorrow.toISOString().slice(0, 10)}"></div>` : ""}
      <div class="field"><label>${fu ? "Note (what did the customer say?)" : "What does the customer want? (product, quantity)"}</label><textarea name="note" ${fu ? "" : "required"}></textarea></div>
      <button class="btn block">${fu ? "Save follow-up" : "Mark interested"}</button></form>`);
    $("#sf", b).onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target), n = String(f.get("note") || "").trim();
      try {
  await Store.leads.update(l.id, { status: kind, followUpDate: fu ? f.get("date") : null, note: n ? (l.note ? l.note + "\n" : "") + fmtDate(ymd()) + ": " + n : l.note });
  closeModal(); toast(fu ? "Follow-up saved" : "Marked interested. Admin will confirm the deal."); leads();
} catch (err) { fail(err); }
    };
  }
  function noteModal(l) {
    const b = modal("Add note", `<form id="nf"><div class="field"><label>${esc(l.business)}</label><textarea name="note" required></textarea></div><button class="btn block">Save note</button></form>`);
    $("#nf", b).onsubmit = async e => {
      e.preventDefault(); const n = String(new FormData(e.target).get("note")).trim();
      await Store.leads.update(l.id, { note: (l.note ? l.note + "\n" : "") + fmtDate(ymd()) + ": " + n }); closeModal(); toast("Note saved"); leads();
    };
  }

  /* ---------- sales ---------- */
  async function sales() {
    const sl = await Store.sales.list({ employeeId: me.id });
    const conf = sl.filter(s => s.status === "confirmed");
    const body = `<div class="stats">
      ${stat("Confirmed sales", money(sumSales(sl, s => s.status === "confirmed")), `${conf.length} deals`)}
      ${stat("Commission earned", money(sumComm(sl, s => s.status === "confirmed")), `${S.commissionPct}% of confirmed sales`, "accent")}
      ${stat("Commission paid to you", money(sumComm(sl, s => s.paid)), "Already given by admin")}
      ${stat("Still to receive", money(sumComm(sl, s => s.status === "confirmed" && !s.paid)), "Confirmed but not paid yet")}
      ${stat("Waiting for payment", money(sumSales(sl, s => s.status === "pending")), "Customer has not paid yet")}</div>
      ${panel("All my sales", table(["Date", "Customer", "Details", "Sale amount", "Your commission", "Status"], sl.map(s => [fmtDate(s.date), `<strong>${esc(s.customer || "–")}</strong>`, esc(s.product || "–"), money(s.amount), s.status === "confirmed" ? `<strong>${money(s.commission)}</strong> ${s.paid ? pill("paid") : pill("unpaid")}` : `<span class="muted">${money(s.commission)} after payment</span>`, pill(s.status === "pending" ? "sale_pending" : "confirmed")]), "No sales yet. Your sales are added by the admin after the customer pays."))}`;
    view("sales", "My sales", "Sales and commission confirmed by admin.", body);
  }

  /* ---------- attendance ---------- */
  async function attendance() {
    const days = await Store.attendance.forEmployee(me.id, 31);
    const present = days.filter(d => d.first).length, late = days.filter(d => d.late).length;
    const body = `<div class="stats">${stat("Days present", present, "Last 31 days")}${stat("Late logins", late, `After ${time12(S.officeStart)} + ${S.graceMin} min`)}${stat("Office time", `${time12(S.officeStart)} – ${time12(S.officeEnd)}`, `Lunch ${time12(S.lunchStart)} – ${time12(S.lunchEnd)}`)}</div>
      ${panel("Attendance history", table(["Date", "Login", "Logout", "Time worked", "Status"], days.map(d => [fmtDate(d.date), fmtTime(d.first), d.open ? `<span class="muted">Still logged in</span>` : d.missed ? `<span class="muted">No logout</span>` : fmtTime(d.last), d.first ? fmtDur(d.workedMs) : "–", pill(d.status) + (d.late && d.status === "working" ? " " + pill("late") : "")])))}`;
    view("attendance", "My attendance", "Your login and logout times.", body);
  }

  /* ---------- profile ---------- */
  async function profile() {
    const body = `<div class="cols">${panel("My details", `<div class="field"><label>Name</label><div>${esc(me.name)}</div></div><div class="field"><label>Email</label><div>${esc(me.email)}</div></div><div class="field"><label>Mobile</label><div>${esc(me.phone || "–")}</div></div><div class="field"><label>Joined</label><div>${fmtDate(me.createdAt)}</div></div>`)}
      ${panel("Change password", `<form id="pf"><div class="field"><label>Current password</label><input type="password" name="old" required autocomplete="current-password"></div><div class="field"><label>New password</label><input type="password" name="n1" minlength="8" required autocomplete="new-password"><span class="hint">At least 8 characters</span></div><div class="field"><label>Confirm new password</label><input type="password" name="n2" minlength="8" required autocomplete="new-password"></div><button class="btn">Update password</button></form>`)}</div>`;
    view("profile", "My profile", "", body);
    $("#pf").onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target);
      if (f.get("n1") !== f.get("n2")) return toast("New passwords do not match", "err");
      try { await Store.auth.changePassword(me.id, f.get("old"), f.get("n1")); e.target.reset(); toast("Password updated"); } catch (err) { fail(err); }
    };
  }

  window.addEventListener("hashchange", route);
  window.addEventListener("storage", ev => { if (ev.key === "fh_session_employee" && !ev.newValue) location.replace("index.html"); });
  route();
})();
