const API_URL = "https://fashion-hub-vhq3.onrender.com";

const API = {
  token: null,

  setSession(session) {
    this.token = session?.access_token || null;
  },

  async request(path, options = {}) {
    const response = await fetch(API_URL + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(this.token
          ? { Authorization: "Bearer " + this.token }
          : {}),
        ...(options.headers || {})
      }
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Request failed.");
    }

    return result;
  },

  async login(role, email, password) {
    const result = await this.request("/api/login", {
      method: "POST",
      body: JSON.stringify({ role, email, password })
    });

    this.setSession(result.session);
    return result;
  },

  async register(details) {
    return this.request("/api/register", {
      method: "POST",
      body: JSON.stringify(details)
    });
  },

  async me() {
    return this.request("/api/me");
  },

  async list(table) {
    const result = await this.request("/api/data/" + table);
    return result.data;
  },

  async approveEmployee(id) {
    return this.request("/api/admin/approve/" + id, {
      method: "POST"
    });
  }
};

(function (global) {
  "use strict";
  const KEY = "fh_data_v1";
  const SESS = { admin: "fh_session_admin", employee: "fh_session_employee" };
  const ADMIN_EMAIL = "amijsutar456@gmail.com";
  const ADMIN_HASH = "de4b2c9a0a04030dea9471bc3ad5f27bdfc10315b148220ce30c12297000c339"; // password code me nahi likha, sirf uska hash hai

  /* ---------- small helpers ---------- */
  function sha256(msg) {
    const rr = (v, a) => (v >>> a) | (v << (32 - a));
    const utf = unescape(encodeURIComponent(msg)), bytes = [];
    for (let i = 0; i < utf.length; i++) bytes.push(utf.charCodeAt(i));
    const bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    for (let i = 3; i >= 0; i--) bytes.push((hi >>> (i * 8)) & 255);
    for (let i = 3; i >= 0; i--) bytes.push((lo >>> (i * 8)) & 255);
    const K = [], H = [];
    for (let n = 2, c = 0; c < 64; n++) {
      let p = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
      if (!p) continue;
      if (c < 8) H[c] = (Math.pow(n, 0.5) % 1 * 4294967296) | 0;
      K[c++] = (Math.pow(n, 1 / 3) % 1 * 4294967296) | 0;
    }
    for (let i = 0; i < bytes.length; i += 64) {
      const w = [];
      for (let j = 0; j < 16; j++) w[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
      for (let j = 16; j < 64; j++) {
        const s0 = rr(w[j - 15], 7) ^ rr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        const s1 = rr(w[j - 2], 17) ^ rr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let j = 0; j < 64; j++) {
        const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[j] + w[j]) | 0;
        const S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      const v = [a, b, c, d, e, f, g, h];
      for (let j = 0; j < 8; j++) H[j] = (H[j] + v[j]) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const hashPw = (email, pw) => sha256(String(email).trim().toLowerCase() + "|" + pw + "|fashionhub");
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const pad = n => String(n).padStart(2, "0");
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nowIso = () => new Date().toISOString();
  const pub = u => { if (!u) return null; const { hash, ...r } = u; return r; };

  /* ---------- storage ---------- */
  const defaults = () => ({
    version: 1,
    settings: { company: "Fashion Hub", officeStart: "10:00", officeEnd: "17:00", lunchStart: "13:00", lunchEnd: "14:00", graceMin: 15, deductLunch: true, weeklyOff: 0, commissionPct: 20 },
    users: [{ id: "admin-1", role: "admin", name: "Admin", email: ADMIN_EMAIL, phone: "", hash: ADMIN_HASH, status: "approved", createdAt: nowIso() }],
    leads: [], sales: [], attendance: [], resets: []
  });
  function load() {
    let db = null;
    try { db = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.users)) { db = defaults(); localStorage.setItem(KEY, JSON.stringify(db)); }
    db.settings = Object.assign(defaults().settings, db.settings || {});
    if (!db.users.some(u => u.role === "admin")) db.users.unshift(defaults().users[0]);
    return db;
  }
  const save = db => localStorage.setItem(KEY, JSON.stringify(db));
  function tx(fn) { const db = load(); const r = fn(db); save(db); return r; }

  /* ---------- auth ---------- */
  const auth = {
    async login(role, email, password) {
      email = String(email || "").trim().toLowerCase();
      const u = load().users.find(x => x.email === email && x.role === role);
      if (!u || u.hash !== hashPw(email, password || "")) throw new Error("Wrong email or password.");
      if (u.status === "pending") throw new Error("Your account is waiting for admin approval. You can login after it is approved.");
      if (u.status === "rejected") throw new Error("Your registration was not approved. Please contact the admin.");
      if (u.status === "suspended") throw new Error("Your account is suspended. Please contact the admin.");
      localStorage.setItem(SESS[role], JSON.stringify({ userId: u.id, at: nowIso() }));
      if (role === "employee") attendance.touch(u.id);
      return pub(u);
    },
    async current(role) {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(SESS[role]) || "null"); } catch (e) { }
      if (!s) return null;
      const u = load().users.find(x => x.id === s.userId && x.role === role);
      if (!u || u.status !== "approved") { localStorage.removeItem(SESS[role]); return null; }
      return pub(u);
    },
    async logout(role) {
      const me = await auth.current(role);
      if (me && role === "employee") attendance.close(me.id);
      localStorage.removeItem(SESS[role]);
    },
    async register({ name, email, phone, password }) {
      email = String(email || "").trim().toLowerCase();
      name = String(name || "").trim();
      if (name.length < 2) throw new Error("Please enter your full name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Please enter a valid email address.");
      if (!/^\d{10}$/.test(String(phone || "").replace(/\D/g, "").slice(-10))) throw new Error("Please enter a 10 digit mobile number.");
      if (String(password || "").length < 8) throw new Error("Password must be at least 8 characters.");
      return tx(db => {
        if (db.users.some(u => u.email === email)) throw new Error("This email is already registered. Please login.");
        db.users.push({ id: uid(), role: "employee", name, email, phone: String(phone).replace(/\D/g, "").slice(-10), hash: hashPw(email, password), status: "pending", createdAt: nowIso() });
        return true;
      });
    },
    async requestReset(email) {
      email = String(email || "").trim().toLowerCase();
      return tx(db => {
        const u = db.users.find(x => x.email === email && x.role === "employee");
        if (u && !db.resets.some(r => r.userId === u.id && !r.done))
          db.resets.push({ id: uid(), userId: u.id, email, requestedAt: nowIso(), done: false });
        return true; // hamesha same jawab, taaki koi email check na kar sake
      });
    },
    async changePassword(userId, oldPw, newPw) {
      if (String(newPw || "").length < 8) throw new Error("New password must be at least 8 characters.");
      return tx(db => {
        const u = db.users.find(x => x.id === userId);
        if (!u || u.hash !== hashPw(u.email, oldPw || "")) throw new Error("Current password is wrong.");
        u.hash = hashPw(u.email, newPw); return true;
      });
    },
    async adminSetPassword(userId, newPw) {
      if (String(newPw || "").length < 8) throw new Error("Password must be at least 8 characters.");
      return tx(db => {
        const u = db.users.find(x => x.id === userId);
        if (!u) throw new Error("User not found.");
        u.hash = hashPw(u.email, newPw);
        db.resets.forEach(r => { if (r.userId === userId) r.done = true; });
        return true;
      });
    }
  };

  /* ---------- users ---------- */
  const users = {
    async list(role = "employee") { return load().users.filter(u => u.role === role).map(pub); },
    async setStatus(id, status) { return tx(db => { const u = db.users.find(x => x.id === id); if (u && u.role !== "admin") u.status = status; }); },
    async create({ name, email, phone, password }) {
      email = String(email || "").trim().toLowerCase();
      if (!name || !email || String(password || "").length < 8) throw new Error("Name, email and a password of 8+ characters are required.");
      return tx(db => {
        if (db.users.some(u => u.email === email)) throw new Error("This email is already registered.");
        db.users.push({ id: uid(), role: "employee", name: name.trim(), email, phone: String(phone || "").replace(/\D/g, "").slice(-10), hash: hashPw(email, password), status: "approved", createdAt: nowIso() });
      });
    }
  };
  const resets = {
    async list() { return load().resets.filter(r => !r.done); }
  };

  /* ---------- paste parser: Google Maps / Excel / WhatsApp se copy kiya data ---------- */
  const PHONE_RE = /(?:\+?91[\s-]*)?0?[6-9]\d{4}[\s-]?\d{5}|0\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}/;
  function normPhone(raw) {
    let d = String(raw || "").replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d[0] === "0" && /^[6-9]/.test(d[1])) d = d.slice(1);
    return d;
  }
  function parseLeads(text) {
    const rows = [];
    const push = (name, phoneRaw, info) => {
      const phone = normPhone(phoneRaw);
      rows.push({ business: String(name || "").trim() || "Unnamed business", phone: phone.length >= 8 ? phone : "", info: info || "" });
    };
    const blocks = String(text || "").replace(/\r/g, "").split(/\n\s*\n/)
      .map(b => b.split("\n").map(s => s.trim()).filter(Boolean)).filter(b => b.length);
    for (const lines of blocks) {
      const withPhone = lines.filter(l => PHONE_RE.test(l)).length;
      if (lines.length > 1 && withPhone <= 1) {               // Google Maps jaisa block: pehli line = naam
        const pl = lines.find(l => PHONE_RE.test(l));
        const nameLine = lines[0] === pl ? "" : lines[0];
        push(nameLine, pl ? pl.match(PHONE_RE)[0] : "", lines.slice(1).filter(l => l !== pl).join(" | "));
      } else {                                                 // ek line = ek business
        let prev = "";
        for (const l of lines) {
          const m = l.match(PHONE_RE);
          if (!m) { prev = l; continue; }
          let name = l.replace(m[0], "").replace(/\t/g, " ").replace(/\s[-–—|:]\s/g, " ")
            .replace(/^[\s,|:–—-]+|[\s,|:–—-]+$/g, "").replace(/\s{2,}/g, " ").replace(/^\d+[.)]\s*/, "");
          if (!name && prev) name = prev;
          push(name, m[0]); prev = "";
        }
      }
    }
    return rows;
  }

  /* ---------- leads ---------- */
  const leads = {
    async list({ employeeId, status, q, order = "desc" } = {}) {
      let a = load().leads.slice();
      if (employeeId === "pool") a = a.filter(l => !l.employeeId);
      else if (employeeId) a = a.filter(l => l.employeeId === employeeId);
      if (status) a = a.filter(l => l.status === status);
      if (q) { const s = String(q).toLowerCase(); a = a.filter(l => (l.business + " " + l.phone + " " + (l.note || "")).toLowerCase().includes(s)); }
      return order === "desc" ? a.reverse() : a;
    },
    async markDuplicates(rows) {
      const have = new Set(load().leads.map(l => l.phone)), seen = new Set();
      return rows.map(r => { const dup = !!r.phone && (have.has(r.phone) || seen.has(r.phone)); if (r.phone) seen.add(r.phone); return Object.assign({}, r, { dup }); });
    },
    async add(rows, employeeId) {
      return tx(db => {
        const have = new Set(db.leads.map(l => l.phone)); let added = 0, skipped = 0;
        for (const r of rows) {
          if (!r.phone || have.has(r.phone)) { skipped++; continue; }
          have.add(r.phone);
          db.leads.push({ id: uid(), employeeId: employeeId || null, business: r.business, phone: r.phone, info: r.info || "", status: "new", note: "", followUpDate: "", assignedOn: employeeId ? ymd() : "", createdAt: nowIso(), updatedAt: nowIso() });
          added++;
        }
        return { added, skipped };
      });
    },
    async poolCount() { return load().leads.filter(l => !l.employeeId).length; },
    async assignFromPool(employeeId, n) {
      return tx(db => {
        const pool = db.leads.filter(l => !l.employeeId).slice(0, Math.max(0, Number(n) || 0));
        pool.forEach(l => { l.employeeId = employeeId; l.assignedOn = ymd(); l.updatedAt = nowIso(); });
        return pool.length;
      });
    },
    async reassign(ids, employeeId) {
      return tx(db => { db.leads.forEach(l => { if (ids.includes(l.id)) { l.employeeId = employeeId || null; l.assignedOn = employeeId ? ymd() : ""; l.updatedAt = nowIso(); } }); });
    },
    async update(id, patch) { return tx(db => { const l = db.leads.find(x => x.id === id); if (l) Object.assign(l, patch, { updatedAt: nowIso() }); }); },
    async remove(ids) { return tx(db => { db.leads = db.leads.filter(l => !ids.includes(l.id)); }); }
  };

  /* ---------- sales & commission ---------- */
  const sales = {
    async list({ employeeId, status } = {}) {
      let a = load().sales.slice().reverse();
      if (employeeId) a = a.filter(s => s.employeeId === employeeId);
      if (status) a = a.filter(s => s.status === status);
      return a;
    },
    async add({ employeeId, leadId, customer, product, amount, received }) {
      amount = Number(amount);
      if (!employeeId) throw new Error("Select an employee.");
      if (!(amount > 0)) throw new Error("Enter a valid sale amount.");
      return tx(db => {
        const pct = Number(db.settings.commissionPct);
        const s = { id: uid(), employeeId, leadId: leadId || null, customer: String(customer || "").trim(), product: String(product || "").trim(), amount, pct, commission: Math.round(amount * pct) / 100, status: received ? "confirmed" : "pending", paid: false, date: ymd(), createdAt: nowIso(), confirmedAt: received ? nowIso() : null };
        db.sales.push(s);
        if (leadId) { const l = db.leads.find(x => x.id === leadId); if (l) { l.status = "sold"; l.updatedAt = nowIso(); } }
        return s;
      });
    },
    async confirm(id) { return tx(db => { const s = db.sales.find(x => x.id === id); if (s && s.status !== "confirmed") { s.status = "confirmed"; s.confirmedAt = nowIso(); } }); },
    async markPaid(id, paid = true) { return tx(db => { const s = db.sales.find(x => x.id === id); if (s) s.paid = !!paid; }); },
    async remove(id) { return tx(db => { db.sales = db.sales.filter(s => s.id !== id); }); }
  };

  /* ---------- attendance (login = check-in, logout = check-out) ---------- */
  const toMin = t => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
  const dayTs = (date, t) => { const [y, mo, d] = date.split("-").map(Number), m = toMin(t); return new Date(y, mo - 1, d, Math.floor(m / 60), m % 60).getTime(); };
  function attInfo(rec, date, s) {
    const sess = (rec && rec.sessions) || [], today = ymd();
    const first = sess.length ? sess[0].in : null;
    const closed = sess.filter(x => x.out);
    const last = closed.length ? closed[closed.length - 1].out : null;
    const open = date === today && sess.some(x => !x.out);
    const missed = sess.some(x => !x.out && date < today);
    let ms = 0;
    const lS = dayTs(date, s.lunchStart), lE = dayTs(date, s.lunchEnd);
    for (const x of sess) {
      const a = new Date(x.in).getTime(), b = x.out ? new Date(x.out).getTime() : (date === today ? Date.now() : null);
      if (b == null || b <= a) continue;
      let d = b - a;
      if (s.deductLunch) d -= Math.max(0, Math.min(b, lE) - Math.max(a, lS));
      ms += Math.max(0, d);
    }
    const f = first ? new Date(first) : null;
    const late = !!f && (f.getHours() * 60 + f.getMinutes()) > toMin(s.officeStart) + Number(s.graceMin || 0);
    const dow = new Date(date + "T00:00:00").getDay();
    let status;
    if (open) status = "working"; else if (first) status = late ? "late" : "present";
    else if (date === today) status = "not_in"; else if (Number(s.weeklyOff) === dow) status = "off"; else status = "absent";
    return { date, first, last, open, missed, late, workedMs: ms, status, sessions: sess };
  }
  const attendance = {
    touch(empId) {
      tx(db => {
        const d = ymd(); let rec = db.attendance.find(a => a.employeeId === empId && a.date === d);
        if (!rec) { rec = { id: uid(), employeeId: empId, date: d, sessions: [] }; db.attendance.push(rec); }
        if (!rec.sessions.some(s => !s.out)) rec.sessions.push({ in: nowIso(), out: null });
      });
    },
    close(empId) {
      tx(db => { const rec = db.attendance.find(a => a.employeeId === empId && a.date === ymd()); if (rec) rec.sessions.forEach(s => { if (!s.out) s.out = nowIso(); }); });
    },
    async forDate(date) {
      const db = load();
      return db.users.filter(u => u.role === "employee" && u.status === "approved" && ymd(new Date(u.createdAt)) <= date)
        .map(u => ({ employee: pub(u), info: attInfo(db.attendance.find(a => a.employeeId === u.id && a.date === date), date, db.settings) }));
    },
    async forEmployee(empId, days = 31) {
      const db = load(), u = db.users.find(x => x.id === empId), out = [];
      const joined = ymd(new Date(u ? u.createdAt : Date.now()));
      for (let i = 0; i < days; i++) {
        const dt = new Date(); dt.setDate(dt.getDate() - i); const d = ymd(dt);
        if (d < joined) break;
        out.push(attInfo(db.attendance.find(a => a.employeeId === empId && a.date === d), d, db.settings));
      }
      return out;
    }
  };

  /* ---------- settings / backup ---------- */
  const settings = {
    async get() { return load().settings; },
    async save(patch) { return tx(db => { Object.assign(db.settings, patch); return db.settings; }); }
  };
  const backup = {
    async export() { return JSON.stringify(load(), null, 2); },
    async reset() { localStorage.removeItem(KEY); localStorage.removeItem(SESS.employee); load(); }
  };

  global.Store = { auth, users, resets, leads, sales, attendance, settings, backup, util: { parseLeads, normPhone, ymd, sha256, hashPw } };
})(typeof window !== "undefined" ? window : globalThis);
