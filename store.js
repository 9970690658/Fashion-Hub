
(function (global) {
  "use strict";

  const API_URL = "https://fashion-hub-vhq3.onrender.com";
  const SESSION_KEY = "fashionhub_supabase_session";

  const session = {
    get() {
      try {
        return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      } catch {
        return null;
      }
    },

    set(value) {
      if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(SESSION_KEY);
    },

    token() {
      return this.get()?.access_token || null;
    }
  };

  // GET answers are reused for 30 seconds, so page changes feel instant
  const cache = new Map();
  const CACHE_MS = 30000;

  const API = {
  
async request(path, options = {}) {
  const token = session.token();

  // any change (save, delete, login, logout) drops the cached data
  const isWrite = options.method && path !== "/api/attendance/check-in";
  if (isWrite) cache.clear();

  let response;

  try {
    response = await fetch(API_URL + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(options.headers || {})
      }
    });
  } catch (error) {
    console.error("Backend connection failed:", error);
    throw new Error("Backend server connection failed.");
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Invalid server response.");
  }

  if (!response.ok) {
    console.error("API ERROR:", path, result);
    throw new Error(result.error || "Database request failed.");
  }

  // drop again: a page may have read old data while the save was running
  if (isWrite) cache.clear();

  return result;
},


    get(path) {
      const hit = cache.get(path);
      if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;

      const promise = this.request(path);
      cache.set(path, { at: Date.now(), promise });
      promise.catch(() => cache.delete(path));
      return promise;
    },

    post(path, body = {}) {
      return this.request(path, {
        method: "POST",
        body: JSON.stringify(body)
      });
    },

    patch(path, body = {}) {
      return this.request(path, {
        method: "PATCH",
        body: JSON.stringify(body)
      });
    },

    put(path, body = {}) {
      return this.request(path, {
        method: "PUT",
        body: JSON.stringify(body)
      });
    },

    delete(path) {
      return this.request(path, { method: "DELETE" });
    },

    async list(table) {
      const result = await this.get("/api/data/" + table);
      return result.data || [];
    }
  };

  const today = () => {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  };

  const uid = () => crypto.randomUUID();

  const mapEmployee = e => ({
    ...e,
    id: e.id,
    userId: e.user_id,
    employerId: e.employer_id,
    name: e.full_name,
    email: e.email
  });

  const mapLead = l => ({
    ...l,
    employeeId: l.employee_id,
    followUpDate: l.followUpDate,
    assignedOn: l.assignedOn,
    createdAt: l.created_at,
    updatedAt: l.updatedAt,
    business: l.business || l.customer_name || ""
  });

  const mapSale = s => ({
    ...s,
    employeeId: s.employeeId,
    leadId: s.leadId,
    createdAt: s.createdAt,
    confirmedAt: s.confirmedAt
  });
  
  // employees.id -> auth user id
  const userIds = new Map();
  const toUserId = id => userIds.get(id) || id;

  /* AUTH */

  const auth = {
    async login(role, email, password) {
      const result = await API.post("/api/login", {
        role, email, password
      });

      session.set(result.session);

      if (role === "employee") {
        try {
          await attendance.touch(result.employee.id);
        } catch (e) {
          console.error("Attendance check-in:", e.message);
        }
      }

      return {
        ...result.profile,
        id: result.employee?.id || result.profile.id,
        name: result.profile.full_name || result.profile.name,
        employee: result.employee
          ? mapEmployee(result.employee)
          : null
      };
    },

    async current(role) {
      if (!session.token()) return null;

      try {
        const result = await API.get("/api/me");

        if (role && result.profile.role !== role) return null;

        return {
          ...result.profile,
          id: result.employee?.id || result.profile.id,
          name: result.profile.full_name || result.profile.name,
          employee: result.employee
            ? mapEmployee(result.employee)
            : null
        };
      } catch {
        session.set(null);
        return null;
      }
    },

    async logout(role) {
      try {
        if (role === "employee") {
          await attendance.close();
        }

        await API.post("/api/logout");
      } finally {
        session.set(null);
      }
    },

    async register(details) {
      const result = await API.post("/api/register", details);
      return result;
    },

    async requestReset(email) {
      return API.post("/api/reset-request", { email });
    },

    async changePassword(userId, oldPw, newPw) {
      return API.post("/api/change-password", {
        oldPassword: oldPw,
        newPassword: newPw
      });
    },

    async adminSetPassword(userId, newPw) {
      return API.post("/api/admin/set-password/" + toUserId(userId), {
        password: newPw
      });
    }
  };

  /* USERS */

  const users = {
    async list(role = "employee") {
      if (role === "employee") {
        const [profiles, employees] = await Promise.all([
          API.list("profiles"),
          API.list("employees")
        ]);

        return profiles
          .filter(p => p.role === "employee")
          .map(p => {
            const e = employees.find(x => x.user_id === p.id);

            if (e) userIds.set(e.id, p.id);

            return {
              ...p,
              id: e?.id || p.id,
              name: p.full_name || p.name,
              employeeId: e?.id || null,
              userId: p.id,
              phone: p.phone
            };
          });
      }

      return (await API.list("profiles"))
        .filter(p => p.role === role);
    },

    async setStatus(id, status) {
      return API.post("/api/admin/status/" + toUserId(id), { status });
    },

    async create(details) {
      return API.post("/api/admin/create-employee", details);
    },

    async approve(id) {
      return API.post("/api/admin/approve/" + toUserId(id));
    }
  };

  /* RESET REQUESTS */

  const resets = {
    async list() {
      try {
        return await API.list("resets");
      } catch (e) {
        console.error("Reset list:", e.message);
        return [];
      }
    }
  };

  /* LEADS */

  const leads = {
    async list({ employeeId, status, q, order = "desc" } = {}) {
      let rows = (await API.list("leads")).map(mapLead);

      if (employeeId === "pool") {
        rows = rows.filter(x => !x.employeeId);
      } else if (employeeId) {
        rows = rows.filter(x => x.employeeId === employeeId);
      }

      if (status) rows = rows.filter(x => x.status === status);

      if (q) {
        const query = String(q).toLowerCase();

        rows = rows.filter(x =>
          [x.business, x.phone, x.note, x.info]
            .join(" ")
            .toLowerCase()
            .includes(query)
        );
      }

      if (order === "desc") rows.reverse();

      return rows;
    },

    async markDuplicates(rows) {
      const existing = await this.list();
      const phones = new Set(existing.map(x => x.phone));
      const seen = new Set();

      return rows.map(r => {
        const dup = !!r.phone &&
          (phones.has(r.phone) || seen.has(r.phone));

        if (r.phone) seen.add(r.phone);

        return { ...r, dup };
      });
    },

    async add(rows, employeeId) {
      const result = await API.post("/api/leads", {
        rows: rows.map(r => ({
          ...r,
          employeeId: employeeId || null
        }))
      });

      return {
        added: result.data.length,
        skipped: 0
      };
    },

    async poolCount() {
      return (await this.list({ employeeId: "pool" })).length;
    },

    async assignFromPool(employeeId, n) {
      const pool = await this.list({ employeeId: "pool" });
      const selected = pool.slice(0, Math.max(0, Number(n)));

      for (const lead of selected) {
        await API.patch("/api/leads/" + lead.id, {
          employee_id: employeeId,
          assignedOn: today()
        });
      }

      return selected.length;
    },

    async reassign(ids, employeeId) {
      for (const id of ids) {
        await API.patch("/api/leads/" + id, {
          employee_id: employeeId || null,
          assignedOn: employeeId ? today() : null
        });
      }
    },

    async update(id, patch) {
      const mapped = { ...patch };

      // date column does not accept an empty string
      if (mapped.followUpDate === "") mapped.followUpDate = null;

      if (mapped.employeeId !== undefined) {
        mapped.employee_id = mapped.employeeId;
        delete mapped.employeeId;
      }

      return API.patch("/api/leads/" + id, mapped);
    },

    async remove(ids) {
      for (const id of ids) {
        await API.delete("/api/leads/" + id);
      }
    }
  };

  /* SALES */

  const sales = {
    async list({ employeeId, status } = {}) {
      let rows = (await API.list("sales")).map(mapSale).reverse();

      if (employeeId) {
        rows = rows.filter(x => x.employeeId === employeeId);
      }

      if (status) rows = rows.filter(x => x.status === status);

      return rows;
    },

    async add(details) {
      const result = await API.post("/api/sales", details);
      return mapSale(result.data);
    },

    async confirm(id) {
      return API.patch("/api/sales/" + id, {
        status: "confirmed",
        confirmedAt: new Date().toISOString()
      });
    },

    async markPaid(id, paid = true) {
      return API.patch("/api/sales/" + id, { paid: !!paid });
    },

    async remove(id) {
      return API.delete("/api/sales/" + id);
    }
  };

  /* ATTENDANCE */

  const attendance = {
    async touch() {
      return API.post("/api/attendance/check-in");
    },

    async close() {
      return API.post("/api/attendance/check-out");
    },

    async forDate(date) {
      const [records, employees] = await Promise.all([
        API.list("attendance"),
        API.list("employees")
      ]);

      return employees
        .filter(e => e.status === "active")
        .map(e => {
          const record = records.find(
            r => r.employee_id === e.id &&
              r.attendance_date === date
          );

          return {
            employee: mapEmployee(e),
            info: {
              date,
              first: record?.check_in || null,
              last: record?.check_out || null,
              open: !!record && !record.check_out,
              missed: false,
              late: false,
              workedMs: 0,
              status: record?.status || "not_in",
              sessions: record?.sessions || []
            }
          };
        });
    },

    async forEmployee(empId, days = 31) {
      const records = await API.list("attendance");

      return records
        .filter(r => r.employee_id === empId)
        .sort((a, b) =>
          b.attendance_date.localeCompare(a.attendance_date)
        )
        .slice(0, days)
        .map(r => ({
          date: r.attendance_date,
          first: r.check_in,
          last: r.check_out,
          open: !r.check_out,
          missed: false,
          late: false,
          workedMs: 0,
          status: r.status,
          sessions: r.sessions || []
        }));
    }
  };

  /* SETTINGS */

  const settings = {
    async get() {
      const result = await API.get("/api/settings");
      return result.data;
    },

    async save(patch) {
      const current = await this.get();

      const result = await API.put("/api/settings", {
        ...current,
        ...patch
      });

      return result.data;
    }
  };

  /* BACKUP */

  const backup = {
    async export() {
      const tables = [
        "profiles",
        "employees",
        "leads",
        "sales",
        "attendance",
        "orders",
        "commissions",
        "calling_reports",
        "app_settings",
        "resets"
      ];

      const output = {};

      for (const table of tables) {
        output[table] = await API.list(table);
      }

      output.exportedAt = new Date().toISOString();

      return JSON.stringify(output, null, 2);
    },

    async reset() {
      throw new Error(
        "Cloud reset is disabled. Contact the administrator."
      );
    }
  };

  global.Store = {
    auth,
    users,
    resets,
    leads,
    sales,
    attendance,
    settings,
    backup,

    util: {
      uid,
      ymd: today,

      normPhone(raw) {
        let d = String(raw || "").replace(/\D/g, "");
        if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
        if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
        return d;
      },

      parseLeads(text) {
        const lines = String(text || "").split(/\r?\n/);
        const result = [];

        for (const line of lines) {
          const phone = line.match(/(?:\+?91[\s-]*)?[6-9]\d{9}/);

          if (phone) {
            result.push({
              business: line.replace(phone[0], "").trim() || "Unnamed business",
              phone: this.normPhone(phone[0]),
              info: ""
            });
          }
        }

        return result;
      }
    }
  };

})(window);
