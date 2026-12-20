/* Admin panel (admin.html) */
(async function () {
  const NAV = [
    { id: "dashboard", label: "Dashboard", icon: "home" }, { id: "approvals", label: "Approvals", icon: "check" }, { id: "employees", label: "Employees", icon: "users" },
    { id: "data", label: "Give data", icon: "database" }, { id: "leads", label: "All leads", icon: "list" }, { id: "sales", label: "Sales & commission", icon: "rupee" },
    { id: "attendance", label: "Attendance", icon: "clock" }, { id: "settings", label: "Settings", icon: "cog" }
  ];
  let me, S, EMPS = [], RESETS = [], badge = 0;
  const approved = () => EMPS.filter(e => e.status === "approved");
  const nameOf = id => (EMPS.find(e => e.id === id) || {}).name || "Pool";
  const empOpts = (sel, first) => (first !== undefined ? `<option value="">${first}</option>` : "") + approved().map(e => `<option value="${e.id}" ${e.id === sel ? "selected" : ""}>${esc(e.name)}</option>`).join("");
  const sum = (a, k) => a.reduce((n, x) => n + Number(x[k] || 0), 0);
  const genPw = () => "Fh@" + Math.floor(10000 + Math.random() * 89999);

  function loginView() {
    authLayout({ heading: "Run the whole<br>business from here.", text: "Approve employees, give daily data, confirm deals and commission, and see who logged in and when.",
      points: ["Every employee needs your approval", "Fast copy-paste data for each employee", "Confirm deals and add commission", "Login and logout time of everyone"],
      title: "Admin login", sub: "Only for the business owner.",
      form: `<div class="notice err" id="msg" style="display:none"></div><form id="f"><div class="field"><label>Admin email</label><input name="email" type="email" required autocomplete="username"></div><div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password"></div><button class="btn block">Login to admin panel</button></form>`,
      foot: `<span>Are you an employee? <a href="index.html">Employee login</a></span>` });
    $("#f").onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target);
      try { await Store.auth.login("admin", f.get("email"), f.get("password")); location.hash = "#/dashboard"; route(); }
      catch (err) { const m = $("#msg"); m.textContent = err.message; m.style.display = "block"; }
    };
  }
  async function logout() { await Store.auth.logout("admin"); loginView(); }
  function view(page, title, sub, body, actions = "") {
    const nav = NAV.map(n => n.id === "approvals" ? { ...n, badge } : n);
    shell({ brandSub: "Admin panel", nav, active: page, user: { name: "Admin", sub: me.email }, title, sub, actions, body, onLogout: logout });
  }
  async function route() {
    me = await Store.auth.current("admin");
    if (!me) return loginView();
    S = await Store.settings.get();
    [EMPS, RESETS] = await Promise.all([Store.users.list("employee"), Store.resets.list()]);
    badge = EMPS.filter(e => e.status === "pending").length + RESETS.length;
    const page = (location.hash.replace(/^#\//, "") || "dashboard").split("/")[0];
    try { await ({ dashboard, approvals, employees, data, leads, sales, attendance, settings }[page] || dashboard)(); } catch (e) { fail(e); }
  }

  /* ---------- confirm deal (lead -> sale) ---------- */
  function dealModal(l) {
    const b = modal("Confirm deal", `<p class="muted">${esc(l.business)} · ${esc(fmtPhone(l.phone))}<br>Employee: <strong>${esc(nameOf(l.employeeId))}</strong>${l.note ? `<br>Note: ${esc(l.note).replace(/\n/g, "<br>")}` : ""}</p>
      <form id="df"><div class="field"><label>Customer / business name</label><input name="customer" value="${esc(l.business)}"></div>
      <div class="field"><label>What did the customer buy?</label><input name="product" placeholder="e.g. 20 T-shirts"></div>
      <div class="field"><label>Sale amount (₹)</label><input name="amount" type="number" min="1" step="0.01" required></div>
      <label class="check"><input type="checkbox" name="received" checked> Customer has paid me (add commission now)</label>
      <div class="notice ok" id="cm">Employee commission (${S.commissionPct}%): ₹0</div>
      <button class="btn block">Save deal and remove lead from employee</button></form>`);
    const f = $("#df", b);
    f.elements.amount.oninput = () => $("#cm", b).textContent = `Employee commission (${S.commissionPct}%): ${money(Math.round(Number(f.elements.amount.value || 0) * S.commissionPct) / 100)}`;
    f.onsubmit = async e => {
      e.preventDefault();
      try { await Store.sales.add({ employeeId: l.employeeId, leadId: l.id, customer: f.elements.customer.value, product: f.elements.product.value, amount: f.elements.amount.value, received: f.elements.received.checked }); closeModal(); toast("Deal saved"); route(); } catch (err) { fail(err); }
    };
  }
  function dealsTable(a) {
    return table(["Business", "Phone", "Employee", "Note", ""], a.map(l => [`<strong>${esc(l.business)}</strong>`, fmtPhone(l.phone), esc(nameOf(l.employeeId)), `<span class="small">${esc((l.note || "–").split("\n").pop())}</span>`, `<button class="btn sm" data-deal="${l.id}">Confirm deal</button>`]), "No interested customers waiting.");
  }
  function bindDeals(list) { $$("[data-deal]").forEach(b => b.onclick = () => dealModal(list.find(l => l.id === b.dataset.deal))); }

  /* ---------- dashboard ---------- */
  async function dashboard() {
    const [lead, sl, att] = await Promise.all([Store.leads.list(), Store.sales.list(), Store.attendance.forDate(ymd())]);
    const ap = approved(), today = ymd(), month = today.slice(0, 7), inM = s => (s.confirmedAt || s.createdAt).slice(0, 7) === month;
    const conf = sl.filter(s => s.status === "confirmed"), confM = conf.filter(inM), deals = lead.filter(l => l.status === "interested");
    const here = att.filter(a => a.info.first).length;
    const perf = ap.map(e => {
      const L = lead.filter(l => l.employeeId === e.id), M = confM.filter(s => s.employeeId === e.id), a = att.find(x => x.employee.id === e.id);
      return [`<strong>${esc(e.name)}</strong>`, L.filter(l => l.status !== "sold").length, L.filter(l => l.status === "interested").length, money(sum(M, "amount")), money(sum(M, "commission")), a ? pill(a.info.status) : ""];
    });
    const body = `<div class="stats">
      ${stat("Employees", ap.length, `${EMPS.length - ap.length} not active`)}
      ${stat("Waiting for approval", badge, badge ? `<a href="#/approvals">Review now</a>` : "Nothing pending")}
      ${stat("Logged in today", `${here}/${ap.length}`, "Employees who logged in")}
      ${stat("Leads given today", lead.filter(l => l.assignedOn === today).length, `${lead.filter(l => !l.employeeId).length} in pool`)}
      ${stat("Deals to confirm", deals.length, "Interested customers")}
      ${stat("Sales this month", money(sum(confM, "amount")), "Payment received")}
      ${stat("Commission to pay", money(sum(conf.filter(s => !s.paid), "commission")), "Confirmed, not paid yet", "accent")}</div>
      ${panel("Deals to confirm", dealsTable(deals.slice(0, 8)), deals.length > 8 ? `<a href="#/leads" class="small">See all</a>` : "")}
      <div class="cols">${panel("Employee performance this month", table(["Employee", "Active leads", "Interested", "Sales", "Commission", "Today"], perf, "No approved employees yet."))}
      ${panel("Today's attendance", table(["Employee", "Login", "Status"], att.map(a => [esc(a.employee.name), fmtTime(a.info.first), pill(a.info.status) + (a.info.late && a.info.status === "working" ? " " + pill("late") : "")]), "No employees yet."), `<a href="#/attendance" class="small">Full report</a>`)}</div>`;
    view("dashboard", "Dashboard", new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }), body);
    bindDeals(deals);
  }

  /* ---------- approvals ---------- */
  async function approvals() {
    const pend = EMPS.filter(e => e.status === "pending");
    const body = `${panel("New employee registrations", table(["Name", "Email", "Mobile", "Applied", ""], pend.map(e => [`<strong>${esc(e.name)}</strong>`, esc(e.email), esc(e.phone || "–"), fmtDate(e.createdAt), `<div class="actions"><button class="btn sm good" data-ok="${e.id}">Approve</button><button class="btn sm danger" data-no="${e.id}">Reject</button></div>`]), "No one is waiting for approval."))}
      ${panel("Password reset requests", table(["Employee", "Email", "Requested", ""], RESETS.map(r => [`<strong>${esc(nameOf(r.userId))}</strong>`, esc(r.email), fmtDate(r.requestedAt), `<button class="btn sm" data-pw="${r.userId}">Set new password</button>`]), "No reset requests."))}`;
    view("approvals", "Approvals", "An employee can open the dashboard only after you approve.", body);
    $$("[data-ok]").forEach(b => b.onclick = async () => { await Store.users.setStatus(b.dataset.ok, "approved"); toast("Employee approved"); route(); });
    $$("[data-no]").forEach(b => b.onclick = async () => { await Store.users.setStatus(b.dataset.no, "rejected"); toast("Rejected"); route(); });
    $$("[data-pw]").forEach(b => b.onclick = () => passwordModal(b.dataset.pw));
  }
  function passwordModal(id) {
    const e = EMPS.find(x => x.id === id);
    const b = modal("Set new password", `<p class="muted">${esc(e.name)} · ${esc(e.email)}<br>Tell this password to the employee. They can change it from their Profile.</p><form id="pw"><div class="field"><label>New temporary password</label><input name="pw" value="${genPw()}" minlength="8" required></div><button class="btn block">Save password</button></form>`);
    $("#pw", b).onsubmit = async ev => { ev.preventDefault(); try { await Store.auth.adminSetPassword(id, new FormData(ev.target).get("pw")); closeModal(); toast("Password updated. Give it to the employee."); route(); } catch (err) { fail(err); } };
  }

  /* ---------- employees ---------- */
  async function employees() {
    const att = await Store.attendance.forDate(ymd());
    const rows = EMPS.map(e => { const a = att.find(x => x.employee.id === e.id);
      return [`<strong>${esc(e.name)}</strong><span class="sub">${esc(e.email)}</span>`, esc(e.phone || "–"), pill(e.status), e.status === "approved" && a ? pill(a.info.status) : "–", fmtDate(e.createdAt),
        `<div class="actions"><button class="btn sm ghost" data-view="${e.id}">View</button>${e.status === "approved" ? `<button class="btn sm danger" data-st="${e.id}" data-to="suspended">Suspend</button>` : `<button class="btn sm good" data-st="${e.id}" data-to="approved">${e.status === "pending" ? "Approve" : "Activate"}</button>`}<button class="btn sm ghost" data-pw="${e.id}">Password</button></div>`]; });
    view("employees", "Employees", "All employees and their access.", panel("All employees", table(["Employee", "Mobile", "Access", "Today", "Joined", ""], rows, "No employees yet.")), `<button class="btn" id="addEmp">${ico("plus", 16)} Add employee</button>`);
    $("#addEmp").onclick = addEmployeeModal;
    $$("[data-view]").forEach(b => b.onclick = () => employeeModal(b.dataset.view));
    $$("[data-st]").forEach(b => b.onclick = async () => { await Store.users.setStatus(b.dataset.st, b.dataset.to); toast("Updated"); route(); });
    $$("[data-pw]").forEach(b => b.onclick = () => passwordModal(b.dataset.pw));
  }
  function addEmployeeModal() {
    const b = modal("Add employee", `<p class="muted">The account is approved immediately.</p><form id="ae"><div class="field"><label>Full name</label><input name="name" required></div><div class="two"><div class="field"><label>Email</label><input name="email" type="email" required></div><div class="field"><label>Mobile</label><input name="phone"></div></div><div class="field"><label>Password</label><input name="password" value="${genPw()}" minlength="8" required></div><button class="btn block">Create employee</button></form>`);
    $("#ae", b).onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await Store.users.create(f); closeModal(); toast("Employee created"); route(); } catch (err) { fail(err); } };
  }
  async function employeeModal(id) {
    const e = EMPS.find(x => x.id === id);
    const [L, sl, days] = await Promise.all([Store.leads.list({ employeeId: id }), Store.sales.list({ employeeId: id }), Store.attendance.forEmployee(id, 7)]);
    const cnt = k => L.filter(l => l.status === k).length, conf = sl.filter(s => s.status === "confirmed");
    modal(e.name, `<div class="chips mb"><span class="chip">${esc(e.email)}</span><span class="chip">${esc(e.phone || "no mobile")}</span>${pill(e.status)}</div>
      <div class="chips mb"><span class="chip">New/no answer: ${cnt("new") + cnt("no_answer")}</span><span class="chip">Follow-up: ${cnt("followup")}</span><span class="chip">Interested: ${cnt("interested")}</span><span class="chip">Not interested: ${cnt("not_interested")}</span><span class="chip">Deals done: ${cnt("sold")}</span></div>
      <div class="chips mb"><span class="chip">Confirmed sales: ${money(sum(conf, "amount"))}</span><span class="chip">Commission earned: ${money(sum(conf, "commission"))}</span><span class="chip">Commission unpaid: ${money(sum(conf.filter(s => !s.paid), "commission"))}</span></div>
      <h3 class="mb">Last 7 days</h3>${table(["Date", "Login", "Logout", "Worked", "Status"], days.map(d => [fmtDate(d.date), fmtTime(d.first), d.open ? "Working" : d.missed ? "No logout" : fmtTime(d.last), d.first ? fmtDur(d.workedMs) : "–", pill(d.status)]))}`, { wide: true });
  }

  /* ---------- give data (fast paste) ---------- */
  async function data() {
    const ap = approved(), today = ymd();
    const [pool, all] = await Promise.all([Store.leads.poolCount(), Store.leads.list()]);
    const given = ap.map(e => { const L = all.filter(l => l.employeeId === e.id); return [`<strong>${esc(e.name)}</strong>`, L.filter(l => l.assignedOn === today).length, L.filter(l => l.status === "new" || l.status === "no_answer").length, L.filter(l => l.status === "followup").length, L.filter(l => l.status === "interested").length]; });
    const body = `<div class="cols"><section class="panel"><div class="panel-head"><h3>Paste data and give</h3></div>
      ${ap.length ? "" : `<div class="notice">No approved employee yet. Approve an employee first.</div>`}
      <div class="field"><label>Give to</label><select id="to">${empOpts("", "Keep in pool (give later)")}</select></div>
      <div class="field"><label>Paste business name and phone number</label><textarea id="paste" rows="9" placeholder="Paste copied data here. Works with Google Maps, Excel and WhatsApp.&#10;&#10;Shree Ganesh Tailors, 98765 43210&#10;Raj Boutique 91234 56789"></textarea><span class="hint">Duplicate numbers (already given to anyone) are skipped automatically.</span></div>
      <div id="prev"></div><div class="row"><button class="btn" id="go" disabled>Give leads</button><button class="btn ghost" id="clr">Clear</button></div></section>
      <div>${panel("Data pool", `<div class="stat" style="margin-bottom:14px"><div class="label">Not given to anyone yet</div><div class="num">${pool}</div></div>
        <form id="pf" class="row"><input class="input" type="number" id="pn" min="1" value="10" style="width:90px"><select class="input" id="pe">${empOpts("")}</select><button class="btn" ${pool && ap.length ? "" : "disabled"}>Give from pool</button></form>`)}
      ${panel("Employee data summary", table(["Employee", "Given today", "To call", "Follow-up", "Interested"], given, "No employees yet."))}</div></div>`;
    view("data", "Give data", "Paste once, give to an employee in seconds.", body);
    let rows = [];
    const upd = async () => {
      rows = await Store.leads.markDuplicates(Store.util.parseLeads($("#paste").value));
      const good = rows.filter(r => r.phone && !r.dup), dup = rows.filter(r => r.dup).length, nop = rows.filter(r => !r.phone).length, to = $("#to");
      $("#prev").innerHTML = rows.length ? `<div class="preview-sum"><span class="pill green">${good.length} ready</span>${dup ? `<span class="pill amber">${dup} duplicate, skipped</span>` : ""}${nop ? `<span class="pill red">${nop} without phone, skipped</span>` : ""}</div>${table(["#", "Business", "Phone", "Check"], rows.slice(0, 50).map((r, i) => [i + 1, esc(r.business), r.phone ? fmtPhone(r.phone) : "–", r.dup ? pill("pending").replace("Waiting approval", "Duplicate") : r.phone ? "OK" : "No phone"]))}${rows.length > 50 ? `<div class="small muted mb">Showing first 50 of ${rows.length}</div>` : ""}` : "";
      $("#go").disabled = !good.length; $("#go").textContent = good.length ? `Give ${good.length} leads to ${to.value ? nameOf(to.value) : "pool"}` : "Give leads";
    };
    $("#paste").oninput = upd; $("#to").onchange = upd;
    $("#clr").onclick = () => { $("#paste").value = ""; upd(); };
    $("#go").onclick = async () => { const to = $("#to").value, r = await Store.leads.add(rows.filter(x => x.phone && !x.dup), to || null); toast(`${r.added} leads ${to ? "given to " + nameOf(to) : "saved in pool"}`); data(); };
    $("#pf").onsubmit = async e => { e.preventDefault(); if (!$("#pe").value) return toast("Select an employee", "err"); const n = await Store.leads.assignFromPool($("#pe").value, $("#pn").value); toast(`${n} leads given to ${nameOf($("#pe").value)}`); route(); };
  }

  /* ---------- all leads ---------- */
  const lf = { emp: "", status: "", q: "" };
  async function leads() {
    const body = `<div class="filters"><select class="input" id="fe"><option value="">All employees</option><option value="pool">Pool (not given)</option>${empOpts(lf.emp)}</select>
      <select class="input" id="fs"><option value="">All status</option>${["new", "no_answer", "followup", "interested", "not_interested", "sold"].map(k => `<option value="${k}" ${lf.status === k ? "selected" : ""}>${PILLS[k][1]}</option>`).join("")}</select>
      <input class="input" id="fq" placeholder="Search name or number" value="${esc(lf.q)}"></div>
      <section class="panel"><div class="row mb" id="bulk"><span class="muted small" id="selc">0 selected</span><select class="input" id="bt" style="width:auto"><option value="">Move to…</option><option value="pool">Pool</option>${empOpts("")}</select><button class="btn sm soft" id="mv">Move</button><button class="btn sm danger" id="dl">Delete</button></div><div id="tb"></div></section>`;
    view("leads", "All leads", "Every lead given to every employee.", body);
    let list = [];
    const draw = async () => {
      list = await Store.leads.list({ employeeId: lf.emp, status: lf.status, q: lf.q });
      const show = list.slice(0, 300);
      $("#tb").innerHTML = table(['<input type="checkbox" id="all">', "Business", "Phone", "Employee", "Status", "Note", "Given", ""], show.map(l => [`<input type="checkbox" data-sel="${l.id}">`, `<strong>${esc(l.business)}</strong>`, fmtPhone(l.phone), esc(l.employeeId ? nameOf(l.employeeId) : "Pool"), pill(l.status), `<span class="small">${esc((l.note || "").split("\n").pop())}</span>`, fmtDate(l.assignedOn), l.status !== "sold" && l.employeeId ? `<button class="btn sm" data-deal="${l.id}">Confirm deal</button>` : ""]), "No leads found.") + (list.length > 300 ? `<div class="small muted">Showing first 300 of ${list.length}. Use filters to narrow.</div>` : "");
      bindDeals(list); const sel = () => $$("[data-sel]:checked").map(c => c.dataset.sel);
      const upd = () => $("#selc").textContent = sel().length + " selected";
      $$("[data-sel]").forEach(c => c.onchange = upd); if ($("#all")) $("#all").onchange = e => { $$("[data-sel]").forEach(c => c.checked = e.target.checked); upd(); };
      $("#mv").onclick = async () => { const ids = sel(); if (!ids.length || !$("#bt").value) return toast("Select leads and a destination", "err"); await Store.leads.reassign(ids, $("#bt").value === "pool" ? null : $("#bt").value); toast("Moved"); draw(); };
      $("#dl").onclick = async () => { const ids = sel(); if (!ids.length) return toast("Select leads first", "err"); if (confirm(`Delete ${ids.length} leads permanently?`)) { await Store.leads.remove(ids); toast("Deleted"); draw(); } };
    };
    $("#fe").onchange = e => { lf.emp = e.target.value; draw(); }; $("#fs").onchange = e => { lf.status = e.target.value; draw(); }; $("#fq").oninput = e => { lf.q = e.target.value; draw(); };
    draw();
  }

  /* ---------- sales & commission ---------- */
  const sf = { emp: "", st: "", month: "" };
  async function sales() {
    const all = await Store.sales.list();
    view("sales", "Sales & commission", `Employee commission is ${S.commissionPct}% and is added only after the customer's payment is confirmed.`,
      `<div class="filters"><select class="input" id="se"><option value="">All employees</option>${empOpts(sf.emp)}</select><select class="input" id="ss"><option value="">All sales</option><option value="pending" ${sf.st === "pending" ? "selected" : ""}>Awaiting payment</option><option value="confirmed" ${sf.st === "confirmed" ? "selected" : ""}>Confirmed</option><option value="unpaid" ${sf.st === "unpaid" ? "selected" : ""}>Commission unpaid</option></select><input class="input" type="month" id="sm" value="${sf.month}"></div><div id="sbox"></div>`,
      `<button class="btn" id="addSale">${ico("plus", 16)} Add sale</button>`);
    const draw = () => {
      let a = all.filter(s => (!sf.emp || s.employeeId === sf.emp) && (!sf.month || s.date.slice(0, 7) === sf.month));
      if (sf.st === "pending" || sf.st === "confirmed") a = a.filter(s => s.status === sf.st); if (sf.st === "unpaid") a = a.filter(s => s.status === "confirmed" && !s.paid);
      const c = a.filter(s => s.status === "confirmed");
      $("#sbox").innerHTML = `<div class="stats">${stat("Confirmed sales", money(sum(c, "amount")), `${c.length} deals`)}${stat("Awaiting payment", money(sum(a.filter(s => s.status === "pending"), "amount")), "Customer has not paid yet")}${stat("Commission earned", money(sum(c, "commission")), "On confirmed sales")}${stat("Commission to pay", money(sum(c.filter(s => !s.paid), "commission")), "Not given yet", "accent")}</div>` +
        panel("Sales", table(["Date", "Employee", "Customer", "Details", "Amount", "Commission", "Status", ""], a.map(s => [fmtDate(s.date), esc(nameOf(s.employeeId)), `<strong>${esc(s.customer || "–")}</strong>`, esc(s.product || "–"), money(s.amount), `${money(s.commission)} <span class="sub">${s.pct}%</span>`,
          s.status === "pending" ? pill("sale_pending") : pill("confirmed") + " " + (s.paid ? pill("paid") : pill("unpaid")),
          `<div class="actions">${s.status === "pending" ? `<button class="btn sm good" data-c="${s.id}">Payment received</button>` : s.paid ? `<button class="btn sm ghost" data-up="${s.id}">Undo paid</button>` : `<button class="btn sm soft" data-p="${s.id}">Mark commission paid</button>`}<button class="btn sm danger" data-d="${s.id}">Delete</button></div>`]), "No sales found."));
      $$("[data-c]").forEach(b => b.onclick = async () => { await Store.sales.confirm(b.dataset.c); toast("Payment confirmed. Commission added."); sales(); });
      $$("[data-p]").forEach(b => b.onclick = async () => { await Store.sales.markPaid(b.dataset.p, true); toast("Marked as paid"); sales(); });
      $$("[data-up]").forEach(b => b.onclick = async () => { await Store.sales.markPaid(b.dataset.up, false); sales(); });
      $$("[data-d]").forEach(b => b.onclick = async () => { if (confirm("Delete this sale?")) { await Store.sales.remove(b.dataset.d); sales(); } });
    };
    $("#se").onchange = e => { sf.emp = e.target.value; draw(); }; $("#ss").onchange = e => { sf.st = e.target.value; draw(); }; $("#sm").onchange = e => { sf.month = e.target.value; draw(); };
    $("#addSale").onclick = () => {
      const b = modal("Add sale", `<form id="sa"><div class="field"><label>Employee</label><select name="employeeId" required>${empOpts("", "Select employee")}</select></div><div class="field"><label>Customer name</label><input name="customer"></div><div class="field"><label>What was sold?</label><input name="product"></div><div class="field"><label>Sale amount (₹)</label><input name="amount" type="number" min="1" step="0.01" required></div><label class="check"><input type="checkbox" name="received" checked> Customer has paid me (add commission now)</label><button class="btn block">Save sale</button></form>`);
      $("#sa", b).onsubmit = async e => { e.preventDefault(); const f = e.target; try { await Store.sales.add({ employeeId: f.elements.employeeId.value, customer: f.elements.customer.value, product: f.elements.product.value, amount: f.elements.amount.value, received: f.elements.received.checked }); closeModal(); toast("Sale added"); sales(); } catch (err) { fail(err); } };
    };
    draw();
  }

  /* ---------- attendance ---------- */
  let attDate = ymd();
  async function attendance() {
    view("attendance", "Attendance", `Office ${time12(S.officeStart)} – ${time12(S.officeEnd)} · Lunch ${time12(S.lunchStart)} – ${time12(S.lunchEnd)} · Late after ${S.graceMin} min`,
      `<div class="filters"><input class="input" type="date" id="ad" max="${ymd()}" value="${attDate}"></div><div id="abox"></div>`);
    const draw = async () => {
      const rows = await Store.attendance.forDate(attDate);
      const c = k => rows.filter(r => r.info.status === k).length;
      $("#abox").innerHTML = `<div class="stats">${stat("Logged in", rows.filter(r => r.info.first).length, `of ${rows.length} employees`)}${stat("Late", rows.filter(r => r.info.late).length, "After grace time")}${stat("Absent", c("absent"), "No login")}${stat("Working now", c("working"), "Not logged out")}</div>` +
        panel(fmtDate(attDate), table(["Employee", "First login", "Last logout", "Time worked", "All sessions", "Status"], rows.map(r => { const i = r.info;
          return [`<strong>${esc(r.employee.name)}</strong>`, fmtTime(i.first), i.open ? `<span class="muted">Still in</span>` : i.missed ? `<span class="muted">No logout</span>` : fmtTime(i.last), i.first ? fmtDur(i.workedMs) : "–", `<span class="small">${i.sessions.map(s => fmtTime(s.in) + " – " + (s.out ? fmtTime(s.out) : "now")).join("<br>") || "–"}</span>`, pill(i.status) + (i.late && i.status === "working" ? " " + pill("late") : "")]; }), "No employees yet."));
    };
    $("#ad").onchange = e => { attDate = e.target.value || ymd(); draw(); };
    draw();
  }

  /* ---------- settings ---------- */
  async function settings() {
    const body = `<div class="cols">${panel("Office and commission", `<form id="sf"><div class="field"><label>Company name</label><input name="company" value="${esc(S.company)}"></div>
      <div class="two"><div class="field"><label>Office start</label><input type="time" name="officeStart" value="${S.officeStart}"></div><div class="field"><label>Office end</label><input type="time" name="officeEnd" value="${S.officeEnd}"></div></div>
      <div class="two"><div class="field"><label>Lunch start</label><input type="time" name="lunchStart" value="${S.lunchStart}"></div><div class="field"><label>Lunch end</label><input type="time" name="lunchEnd" value="${S.lunchEnd}"></div></div>
      <div class="two"><div class="field"><label>Late after (minutes)</label><input type="number" name="graceMin" min="0" max="120" value="${S.graceMin}"></div><div class="field"><label>Commission (%)</label><input type="number" name="commissionPct" min="0" max="100" step="0.5" value="${S.commissionPct}"><span class="hint">Applies to new sales only</span></div></div>
      <div class="field"><label>Weekly off</label><select name="weeklyOff"><option value="0" ${+S.weeklyOff === 0 ? "selected" : ""}>Sunday</option><option value="-1" ${+S.weeklyOff === -1 ? "selected" : ""}>No weekly off</option></select></div>
      <label class="check"><input type="checkbox" name="deductLunch" ${S.deductLunch ? "checked" : ""}> Do not count lunch time in worked hours</label><button class="btn">Save settings</button></form>`)}
      <div>${panel("Change admin password", `<form id="cp"><div class="field"><label>Current password</label><input type="password" name="old" required autocomplete="current-password"></div><div class="field"><label>New password</label><input type="password" name="n1" minlength="8" required autocomplete="new-password"></div><button class="btn">Update password</button></form>`)}
      ${panel("Backup", `<p class="muted small">Demo mode saves data in this browser only. Download a backup now and then.</p><div class="row"><button class="btn soft" id="exp">Download backup</button><button class="btn danger" id="rst">Delete all data</button></div>`)}</div></div>`;
    view("settings", "Settings", "", body);
    $("#sf").onsubmit = async e => { e.preventDefault(); const f = e.target; await Store.settings.save({ company: f.elements.company.value, officeStart: f.elements.officeStart.value, officeEnd: f.elements.officeEnd.value, lunchStart: f.elements.lunchStart.value, lunchEnd: f.elements.lunchEnd.value, graceMin: Number(f.elements.graceMin.value), commissionPct: Number(f.elements.commissionPct.value), weeklyOff: Number(f.elements.weeklyOff.value), deductLunch: f.elements.deductLunch.checked }); toast("Settings saved"); route(); };
    $("#cp").onsubmit = async e => { e.preventDefault(); try { await Store.auth.changePassword(me.id, e.target.elements.old.value, e.target.elements.n1.value); e.target.reset(); toast("Password updated"); } catch (err) { fail(err); } };
    $("#exp").onclick = async () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([await Store.backup.export()], { type: "application/json" })); a.download = `fashion-hub-backup-${ymd()}.json`; a.click(); };
    $("#rst").onclick = async () => { if (confirm("Delete ALL employees, leads, sales and attendance? This cannot be undone.") && confirm("Are you really sure?")) { await Store.backup.reset(); toast("All data deleted"); route(); } };
  }

  window.addEventListener("hashchange", route);
  route();
})();
