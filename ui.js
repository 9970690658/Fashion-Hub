/* Shared UI helpers: icons, formatting, modal, toast, page shell, auth layout */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const ymd = () => Store.util.ymd();
const initials = n => String(n || "FH").trim().split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase();
const fmtTime = iso => iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }) : "–";
const fmtDate = d => { if (!d) return "–"; const x = new Date(String(d).length <= 10 ? d + "T00:00:00" : d); return x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); };
const fmtDur = ms => { const m = Math.max(0, Math.round((ms || 0) / 60000)), h = Math.floor(m / 60), r = m % 60; return `${h ? h + "h " : ""}${r || !h ? r + "m" : ""}`.trim(); };
const time12 = t => { const [h, m] = String(t || "0:0").split(":").map(Number); return `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };
const fmtPhone = p => /^\d{10}$/.test(p) ? p.slice(0, 5) + " " + p.slice(5) : (p || "–");

const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.5.2 4.2 1.8 4.7 4.5"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  rupee: '<path d="M6 4h12M6 9h12M9 4c5 0 6 5 0 5l7 11"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>'
};
const ico = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ""}</svg>`;

const PILLS = {
  pending: ["amber", "Waiting approval"], approved: ["green", "Approved"], rejected: ["red", "Rejected"], suspended: ["red", "Suspended"],
  new: ["blue", "New"], no_answer: ["", "No answer"], followup: ["amber", "Follow-up"], interested: ["green", "Interested"], not_interested: ["red", "Not interested"], sold: ["green", "Deal done"],
  present: ["green", "Present"], late: ["amber", "Late"], working: ["green", "Working now"], absent: ["red", "Absent"], not_in: ["", "Not in yet"], off: ["", "Weekly off"],
  sale_pending: ["amber", "Awaiting payment"], confirmed: ["green", "Confirmed"], paid: ["green", "Paid"], unpaid: ["amber", "Unpaid"]
};
const pill = k => { const p = PILLS[k] || ["", k]; return `<span class="pill ${p[0]}">${esc(p[1])}</span>`; };

function toast(msg, type) {
  let el = $("#toast"); if (!el) { el = document.createElement("div"); el.id = "toast"; el.className = "toast"; document.body.appendChild(el); }
  el.textContent = msg; el.className = "toast show" + (type === "err" ? " err" : "");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 3200);
}
const fail = e => { console.error(e); toast(e && e.message ? e.message : "Something went wrong", "err"); };

function modal(title, html, opts = {}) {
  closeModal();
  const el = document.createElement("div"); el.className = "modal-back"; el.id = "modalBack";
  el.innerHTML = `<div class="modal${opts.wide ? " wide" : ""}" role="dialog" aria-modal="true"><div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${ico("x")}</button></div><div class="modal-body">${html}</div></div>`;
  document.body.appendChild(el);
  el.addEventListener("mousedown", e => { if (e.target === el || e.target.closest("[data-close]")) closeModal(); });
  return $(".modal-body", el);
}
const closeModal = () => { const m = $("#modalBack"); if (m) m.remove(); };
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

function table(headers, rows, emptyMsg) {
  if (!rows.length) return `<div class="empty">${esc(emptyMsg || "Nothing here yet.")}</div>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
const stat = (label, num, hint = "", cls = "") => `<div class="stat ${cls}"><div class="label">${label}</div><div class="num">${num}</div><div class="hint">${hint}</div></div>`;
const panel = (title, body, action = "") => `<section class="panel"><div class="panel-head"><h3>${title}</h3>${action}</div>${body}</section>`;

async function copyText(t) { try { await navigator.clipboard.writeText(t); toast("Copied: " + t); } catch (e) { toast("Copy not supported in this browser", "err"); } }

/* Page shell with sidebar */
function shell({ brandSub, nav, active, user, title, sub, actions = "", body, onLogout }) {
  $("#app").innerHTML = `<div class="app-shell">
  <aside class="sidebar" id="sidebar"><div class="side-brand"><div class="logo">FH</div><div><div class="brand-name">Fashion Hub</div><div class="brand-sub">${esc(brandSub)}</div></div></div>
    <nav class="side-nav">${nav.map(n => `<a class="nav-item ${n.id === active ? "active" : ""}" href="#/${n.id}">${ico(n.icon)}<span>${esc(n.label)}</span>${n.badge ? `<em class="badge">${n.badge}</em>` : ""}</a>`).join("")}</nav>
    <div class="side-user"><div class="avatar">${esc(initials(user.name))}</div><div class="su-text"><strong>${esc(user.name)}</strong><span>${esc(user.sub || "")}</span></div><button class="icon-btn light" id="logoutBtn" title="Logout" aria-label="Logout">${ico("logout")}</button></div></aside>
  <div class="scrim" id="scrim"></div>
  <div class="main-col"><header class="topbar"><button class="icon-btn menu-btn" id="menuBtn" aria-label="Menu">${ico("menu")}</button><div class="page-title"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div><div class="top-actions row">${actions}</div></header>
  <main class="content">${body}</main></div></div>`;
  const sb = $("#sidebar"), sc = $("#scrim");
  const toggle = open => { sb.classList.toggle("open", open); sc.classList.toggle("show", open); };
  $("#menuBtn").onclick = () => toggle(!sb.classList.contains("open"));
  sc.onclick = () => toggle(false);
  $$(".nav-item").forEach(a => a.addEventListener("click", () => toggle(false)));
  $("#logoutBtn").onclick = onLogout;
}

/* Login/register page layout */
function authLayout({ heading, text, points, title, sub, form, foot = "" }) {
  $("#app").innerHTML = `<div class="auth"><section class="auth-art"><div class="logo">FH</div><h1>${heading}</h1><p>${text}</p><ul>${points.map(p => `<li>${ico("check", 18)}<span>${p}</span></li>`).join("")}</ul></section>
  <section class="auth-main"><div class="auth-card"><h2>${title}</h2><p class="sub">${sub}</p>${form}<div class="auth-foot">${foot}</div></div></section></div>`;
}
