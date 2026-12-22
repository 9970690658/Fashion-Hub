
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { createClient } = require("@supabase/supabase-js");

const app = express();

const PORT = process.env.PORT || 10000;
const URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;

if (!URL || !ANON) {
  throw new Error("Missing Supabase configuration.");
}


const allowedOrigins = [
  "https://fashionhub-team.github.io"
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error("CORS: Origin not allowed"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: false
}));

app.use(express.json({ limit: "2mb" }));

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300
}));

function supabase(token) {
  return createClient(URL, ANON, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    },
    global: {
      headers: token
        ? { Authorization: `Bearer ${token}` }
        : {}
    }
  });
}

async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || "")
      .replace(/^Bearer\s+/i, "");

    if (!token) {
      return res.status(401).json({ error: "Login required." });
    }

    const db = supabase(token);
    const { data, error } = await db.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({ error: "Invalid session." });
    }

    const { data: profile, error: pError } = await db
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (pError || !profile) {
      return res.status(403).json({ error: "Profile not found." });
    }

    if (profile.status !== "approved") {
      return res.status(403).json({
        error: "Account is not approved."
      });
    }

    req.db = db;
    req.user = data.user;
    req.profile = profile;

    next();
  } catch (e) {
    res.status(500).json({ error: "Authentication failed." });
  }
}

function admin(req, res, next) {
  if (req.profile.role !== "admin") {
    return res.status(403).json({
      error: "Admin access required."
    });
  }
  next();
}

function employee(req, res, next) {
  if (req.profile.role !== "employee") {
    return res.status(403).json({
      error: "Employee access required."
    });
  }
  next();
}

function fail(res, error) {
  console.error(error);
  return res.status(400).json({
    error: error.message || "Database operation failed."
  });
}

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Fashion Hub Supabase backend running."
  });
});

// LOGIN
app.post("/api/login", async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({
        error: "Email, password and role required."
      });
    }

    if (!["admin", "employee"].includes(role)) {
      return res.status(400).json({ error: "Invalid role." });
    }

    const db = supabase();

    const { data, error } = await db.auth.signInWithPassword({
      email: String(email).trim().toLowerCase(),
      password
    });

    if (error || !data.user) {
      console.error("LOGIN ERROR:", error?.message);
      return res.status(401).json({
        error: "Wrong email or password."
      });
    }

    const userDb = supabase(data.session.access_token);

    const { data: profile, error: pError } = await userDb
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (pError || !profile || profile.role !== role) {
      return res.status(403).json({
        error: "Incorrect login role or profile."
      });
    }

    if (profile.status !== "approved") {
      return res.status(403).json({
        error: "Account is not approved."
      });
    }

    let emp = null;

    if (role === "employee") {
      const { data: record, error: eError } = await userDb
        .from("employees")
        .select("*")
        .eq("user_id", data.user.id)
        .single();

      if (eError || !record || record.status !== "active") {
        return res.status(403).json({
          error: "Active employee record not found."
        });
      }

      emp = record;
    }

    res.json({
      success: true,
      session: data.session,
      profile,
      employee: emp
    });
  } catch (e) {
    fail(res, e);
  }
});

// REGISTER
// Database trigger creates profiles + employees automatically.
app.post("/api/register", async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: "Enter full name." });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""))) {
      return res.status(400).json({ error: "Invalid email." });
    }

    if (!/^\d{10}$/.test(String(phone || "").replace(/\D/g, "").slice(-10))) {
      return res.status(400).json({ error: "Enter valid 10 digit phone." });
    }

    if (!password || password.length < 8) {
      return res.status(400).json({
        error: "Password must be at least 8 characters."
      });
    }

    const db = supabase();

    const { data, error } = await db.auth.signUp({
      email: String(email).trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: String(name).trim(),
          phone: String(phone).replace(/\D/g, "").slice(-10)
        }
      }
    });

    if (error) throw error;

    res.json({
      success: true,
      message: "Registration submitted for admin approval.",
      user: data.user,
      session: data.session
    });
  } catch (e) {
    fail(res, e);
  }
});

// CURRENT USER
app.get("/api/me", auth, async (req, res) => {
  let employee = null;

  if (req.profile.role === "employee") {
    const { data } = await req.db
      .from("employees")
      .select("*")
      .eq("user_id", req.user.id)
      .maybeSingle();

    employee = data;
  }

  res.json({
    success: true,
    profile: req.profile,
    employee
  });
});


// READ TABLES
const TABLES = [
  "profiles",
  "employees",
  "leads",
  "sales",
  "attendance",
  "settings",
  "app_settings",
  "orders",
  "commissions",
  "calling_reports",
  "resets"
];

app.get("/api/data/:table", auth, async (req, res) => {
  try {
    const { table } = req.params;

    if (!TABLES.includes(table)) {
      return res.status(400).json({
        error: "Invalid table."
      });
    }

    // Only admin can read profiles
    if (table === "profiles" && req.profile.role !== "admin") {
      return res.status(403).json({
        error: "Not allowed."
      });
    }

    // Only admin can read reset requests
    if (table === "resets" && req.profile.role !== "admin") {
      return res.status(403).json({
        error: "Admin access required."
      });
    }

    // Use server-side service client for admin reset requests
    const db = table === "resets"
      ? serviceClient()
      : req.db;

    const { data, error } = await db
      .from(table)
      .select("*")
      .limit(1000);

    if (error) throw error;

    return res.json({
      success: true,
      data: data || []
    });

  } catch (e) {
    console.error("READ TABLE ERROR:", e);

    return res.status(500).json({
      error: e.message || "Database operation failed."
    });
  }
});


// LEAD OPERATIONS
app.post("/api/leads", auth, admin, async (req, res) => {
  try {
    const rows = Array.isArray(req.body.rows)
      ? req.body.rows
      : [req.body];

    const payload = rows.map(r => ({
      employer_id: req.user.id,
      employee_id: r.employeeId || null,
      business: r.business || "Unnamed business",
      customer_name: r.business || r.customer_name || "",
      phone: r.phone || null,
      info: r.info || "",
      note: r.note || "",
      notes: r.note || "",
      status: r.status || "new",
      followUpDate: r.followUpDate || null,
      assignedOn: r.employeeId ? new Date().toISOString().slice(0, 10) : null
    }));

    const { data, error } = await req.db
      .from("leads")
      .insert(payload)
      .select();

    if (error) throw error;

    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
});

app.patch("/api/leads/:id", auth, async (req, res) => {
  try {
    const allowed = [
      "business", "customer_name", "phone", "email",
      "info", "note", "notes", "status",
      "employee_id", "followUpDate", "assignedOn"
    ];

    const patch = {};

    for (const key of allowed) {
      if (req.body[key] !== undefined) patch[key] = req.body[key];
    }

    patch.updatedAt = new Date().toISOString();

    let query = req.db.from("leads").update(patch).eq("id", req.params.id);

    if (req.profile.role === "employee") {
      query = query.eq("employee_id", await getEmployeeId(req));
    }

    const { data, error } = await query.select();

    if (error) throw error;

    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
});

app.delete("/api/leads/:id", auth, admin, async (req, res) => {
  try {
    const { error } = await req.db
      .from("leads")
      .delete()
      .eq("id", req.params.id);

    if (error) throw error;

    res.json({ success: true });
  } catch (e) {
    fail(res, e);
  }
});

async function getEmployeeId(req) {
  const { data, error } = await req.db
    .from("employees")
    .select("id")
    .eq("user_id", req.user.id)
    .single();

  if (error || !data) throw new Error("Employee record not found.");

  return data.id;
}

// SALES
app.post("/api/sales", auth, admin, async (req, res) => {
  try {
    const b = req.body;
    const amount = Number(b.amount);

    if (!b.employeeId || !(amount > 0)) {
      return res.status(400).json({ error: "Invalid sale details." });
    }

    const { data: settings } = await req.db
      .from("app_settings")
      .select("value")
      .eq("key", "fashionhub")
      .maybeSingle();

    const pct = Number(settings?.value?.commissionPct ?? 20);

    const payload = {
      employer_id: req.user.id,
      employeeId: b.employeeId,
      leadId: b.leadId || null,
      customer: b.customer || "",
      product: b.product || "",
      amount,
      pct,
      commission: Math.round(amount * pct) / 100,
      status: b.received ? "confirmed" : "pending",
      paid: false,
      date: new Date().toISOString().slice(0, 10),
      confirmedAt: b.received ? new Date().toISOString() : null
    };

    const { data, error } = await req.db
      .from("sales")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;

    if (b.leadId) {
      await req.db.from("leads")
        .update({ status: "sold" })
        .eq("id", b.leadId);
    }

    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
});

app.patch("/api/sales/:id", auth, admin, async (req, res) => {
  try {
    const patch = {};

    if (req.body.status !== undefined) patch.status = req.body.status;
    if (req.body.paid !== undefined) patch.paid = !!req.body.paid;
    if (req.body.confirmedAt !== undefined) patch.confirmedAt = req.body.confirmedAt;

    const { data, error } = await req.db
      .from("sales")
      .update(patch)
      .eq("id", req.params.id)
      .select();

    if (error) throw error;

    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
});

app.delete("/api/sales/:id", auth, admin, async (req, res) => {
  try {
    const { error } = await req.db
      .from("sales")
      .delete()
      .eq("id", req.params.id);

    if (error) throw error;

    res.json({ success: true });
  } catch (e) {
    fail(res, e);
  }
});

// ATTENDANCE
app.post("/api/attendance/check-in", auth, employee, async (req, res) => {
  try {
    const employeeId = await getEmployeeId(req);
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    const { data: record, error: findError } = await req.db
      .from("attendance")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("attendance_date", today)
      .maybeSingle();

    if (findError) throw findError;

    if (record) {
      const sessions = record.sessions || [];

      if (sessions.some(s => !s.out)) {
        return res.json({ success: true, data: record });
      }

      sessions.push({ in: now, out: null });

      const { data, error } = await req.db
        .from("attendance")
        .update({ check_in: record.check_in || now, sessions, status: "present" })
        .eq("id", record.id)
        .select()
        .single();

      if (error) throw error;

      return res.json({ success: true, data });
    }

    const { data, error } = await req.db
      .from("attendance")
      .insert({
        employer_id: record?.employer_id || (await req.db
          .from("employees")
          .select("employer_id")
          .eq("id", employeeId)
          .single()).data.employer_id,
        employee_id: employeeId,
        attendance_date: today,
        check_in: now,
        sessions: [{ in: now, out: null }],
        status: "present"
      })
      .select()
      .single();

    if (error) throw error;

    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
});

app.post("/api/attendance/check-out", auth, employee, async (req, res) => {
  try {
    const employeeId = await getEmployeeId(req);
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    const { data: record, error } = await req.db
      .from("attendance")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("attendance_date", today)
      .single();

    if (error || !record) throw new Error("Check-in record not found.");

    const sessions = (record.sessions || []).map(s =>
      s.out ? s : { ...s, out: now }
    );

    const { data, error: updateError } = await req.db
      .from("attendance")
      .update({ check_out: now, sessions })
      .eq("id", record.id)
      .select()
      .single();

    if (updateError) throw updateError;

    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
});

// ADMIN APPROVAL
app.post("/api/admin/approve/:id", auth, admin, async (req, res) => {
  try {
    const id = req.params.id;

    const { error: pError } = await req.db
      .from("profiles")
      .update({ status: "approved" })
      .eq("id", id)
      .eq("role", "employee");

    if (pError) throw pError;

    const { error: eError } = await req.db
      .from("employees")
      .update({ status: "active" })
      .eq("user_id", id);

    if (eError) throw eError;

    res.json({ success: true });
  } catch (e) {
    fail(res, e);
  }
});

app.post("/api/admin/status/:id", auth, admin, async (req, res) => {
  try {
    const { status } = req.body;

    if (!["approved", "rejected", "suspended"].includes(status)) {
      return res.status(400).json({ error: "Invalid status." });
    }

    const { error: pError } = await req.db
      .from("profiles")
      .update({ status })
      .eq("id", req.params.id)
      .eq("role", "employee");

    if (pError) throw pError;

    const employeeStatus = status === "approved" ? "active" : status;

    const { error: eError } = await req.db
      .from("employees")
      .update({ status: employeeStatus })
      .eq("user_id", req.params.id);

    if (eError) throw eError;

    res.json({ success: true });
  } catch (e) {
    fail(res, e);
  }
});

// SETTINGS
app.get("/api/settings", auth, async (req, res) => {
  try {
    const { data, error } = await req.db
      .from("app_settings")
      .select("value")
      .eq("key", "fashionhub")
      .maybeSingle();

    if (error) throw error;

    const defaults = {
      company: "Fashion Hub",
      officeStart: "10:00",
      officeEnd: "17:00",
      lunchStart: "13:00",
      lunchEnd: "14:00",
      graceMin: 15,
      deductLunch: true,
      weeklyOff: 0,
      commissionPct: 20
    };

    res.json({
      success: true,
      data: { ...defaults, ...(data?.value || {}) }
    });
  } catch (e) {
    fail(res, e);
  }
});

app.put("/api/settings", auth, admin, async (req, res) => {
  try {
    const { data, error } = await req.db
      .from("app_settings")
      .upsert({
        key: "fashionhub",
        value: req.body,
        updated_at: new Date().toISOString()
      }, { onConflict: "key" })
      .select()
      .single();

    if (error) throw error;

    res.json({ success: true, data: data.value });
  } catch (e) {
    fail(res, e);
  }
});



const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function serviceClient() {
  if (!SERVICE_KEY) {
    throw new Error("Service key not configured.");
  }

  return createClient(URL, SERVICE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}

// CHANGE OWN PASSWORD
app.post("/api/change-password", auth, async (req, res) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({
        error: "Password must be at least 8 characters."
      });
    }

    const { error } = await req.db.auth.updateUser({
      password: newPassword
    });

    if (error) throw error;

    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// ADMIN RESET EMPLOYEE PASSWORD
app.post(
  "/api/admin/set-password/:id",
  auth,
  admin,
  async (req, res) => {
    try {
      const { password } = req.body;

      if (!password || password.length < 8) {
        return res.status(400).json({
          error: "Password must be at least 8 characters."
        });
      }

      const { data: target, error: lookupError } =
        await req.db
          .from("profiles")
          .select("id, role")
          .eq("id", req.params.id)
          .single();

      if (lookupError || !target || target.role !== "employee") {
        return res.status(404).json({
          error: "Employee not found."
        });
      }

      const service = serviceClient();

      const { error } = await service.auth.admin.updateUserById(
        target.id,
        { password }
      );

      if (error) throw error;

      res.json({ success: true });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);



// LOGOUT
app.post("/api/logout", auth, async (req, res) => {
  res.json({ success: true });
});

app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Fashion Hub backend running on port " + PORT);
});
