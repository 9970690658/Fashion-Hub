
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { createClient } = require("@supabase/supabase-js");
require("dotenv").config();

const app = express();

const PORT = process.env.PORT || 10000;
const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;

if (!URL || !KEY) {
  throw new Error("Missing Supabase environment variables.");
}

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(",").map(x => x.trim())
    : false
}));
app.use(express.json({ limit: "2mb" }));

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300
}));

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

function client(token) {
  return createClient(URL, KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  });
}

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ")
      ? header.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Login required."
      });
    }

    const db = client(token);

    const { data, error } = await db.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        error: "Invalid session."
      });
    }

    const { data: profile, error: pError } = await db
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (pError || !profile) {
      return res.status(403).json({
        error: "Profile not found."
      });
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
  } catch (error) {
    res.status(500).json({
      error: "Authentication failed."
    });
  }
}

function adminOnly(req, res, next) {
  if (req.profile.role !== "admin") {
    return res.status(403).json({
      error: "Admin access required."
    });
  }
  next();
}

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Fashion Hub Backend is running."
  });
});

// Login
app.post("/api/login", async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({
        error: "Email, password and role required."
      });
    }

    if (!["admin", "employee"].includes(role)) {
      return res.status(400).json({
        error: "Invalid role."
      });
    }

    const auth = createClient(URL, KEY);

    const { data, error } = await auth.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password
    });

    if (error || !data.user) {
      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const db = client(data.session.access_token);

    const { data: profile, error: pError } = await db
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

    let employee = null;

    if (role === "employee") {
      const { data: emp, error: eError } = await db
        .from("employees")
        .select("*")
        .eq("user_id", data.user.id)
        .single();

      if (eError || !emp) {
        return res.status(403).json({
          error: "Employee record not found."
        });
      }

      employee = emp;
    }

    res.json({
      success: true,
      session: data.session,
      profile,
      employee
    });

  } catch (error) {
    res.status(500).json({
      error: "Login failed."
    });
  }
});

// Registration
app.post("/api/register", async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        error: "Name, email and password required."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: "Password must be at least 8 characters."
      });
    }

    const auth = createClient(URL, KEY);

    const { data, error } = await auth.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          phone: phone || ""
        }
      }
    });

    if (error) throw error;

    res.json({
      success: true,
      message: "Registration submitted for approval.",
      user: data.user
    });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// Current user
app.get("/api/me", authenticate, (req, res) => {
  res.json({
    success: true,
    profile: req.profile
  });
});

// Read data
app.get("/api/data/:table", authenticate, async (req, res) => {
  try {
    const table = req.params.table;

    if (!TABLES.includes(table)) {
      return res.status(400).json({
        error: "Table not allowed."
      });
    }

    const { data, error } = await req.db
      .from(table)
      .select("*")
      .limit(1000);

    if (error) throw error;

    res.json({
      success: true,
      data
    });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// Create / update / delete records
app.post("/api/data/:table", authenticate, async (req, res) => {
  try {
    const table = req.params.table;

    if (!TABLES.includes(table)) {
      return res.status(400).json({
        error: "Table not allowed."
      });
    }

    // Generic writes intentionally disabled.
    // Use explicit table-specific routes and policies.
    return res.status(403).json({
      error: "Use authorized table-specific operations."
    });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// Admin approval
app.post(
  "/api/admin/approve/:id",
  authenticate,
  adminOnly,
  async (req, res) => {
    try {
      const { id } = req.params;

      const { error } = await req.db
        .from("profiles")
        .update({ status: "approved" })
        .eq("id", id)
        .eq("role", "employee");

      if (error) throw error;

      res.json({ success: true });

    } catch (error) {
      res.status(400).json({
        error: error.message
      });
    }
  }
);

// Admin reject / suspend
app.post(
  "/api/admin/status/:id",
  authenticate,
  adminOnly,
  async (req, res) => {
    try {
      const { status } = req.body;

      if (!["approved", "rejected", "suspended"].includes(status)) {
        return res.status(400).json({
          error: "Invalid status."
        });
      }

      const { error } = await req.db
        .from("profiles")
        .update({ status })
        .eq("id", req.params.id)
        .eq("role", "employee");

      if (error) throw error;

      res.json({ success: true });

    } catch (error) {
      res.status(400).json({
        error: error.message
      });
    }
  }
);

// Logout
app.post("/api/logout", authenticate, async (req, res) => {
  res.json({ success: true });
});

app.use((req, res) => {
  res.status(404).json({
    error: "Route not found."
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Fashion Hub backend running on port " + PORT);
});
