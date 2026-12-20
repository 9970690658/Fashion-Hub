
const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");
require("dotenv").config();

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(",")
    : true
}));

app.use(express.json({ limit: "2mb" }));

const PORT = process.env.PORT || 10000;

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;

if (!URL || !KEY) {
  throw new Error("Missing Supabase environment variables.");
}

// User-scoped Supabase client.
// Every request uses the logged-in user's JWT and RLS policies.
function userClient(token) {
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

// Authenticate every protected request.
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

    const supabase = userClient(token);

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        error: "Invalid or expired session."
      });
    }

    req.supabase = supabase;
    req.user = data.user;

    next();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Health check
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
        error: "Email, password and role are required."
      });
    }

    if (!["employer", "employee", "admin"].includes(role)) {
      return res.status(400).json({
        error: "Invalid role."
      });
    }

    const authClient = createClient(URL, KEY);

    const { data, error } =
      await authClient.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });

    if (error) {
      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const db = userClient(data.session.access_token);

    const { data: profile, error: profileError } =
      await db.from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .single();

    if (profileError || !profile) {
      await authClient.auth.signOut();
      return res.status(403).json({
        error: "Profile not found."
      });
    }

    if (profile.role !== role) {
      await authClient.auth.signOut();
      return res.status(403).json({
        error: "Incorrect login role."
      });
    }

    if (profile.status !== "approved") {
      await authClient.auth.signOut();
      return res.status(403).json({
        error: "Account is not approved."
      });
    }

    let employee = null;

    if (role === "employee") {
      const { data: emp, error: empError } =
        await db.from("employees")
          .select("*")
          .eq("user_id", data.user.id)
          .single();

      if (empError || !emp) {
        await authClient.auth.signOut();
        return res.status(403).json({
          error: "Employee record is not linked."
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
    res.status(500).json({ error: error.message });
  }
});

// Current logged-in user
app.get("/api/me", authenticate, async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from("profiles")
      .select("*")
      .eq("id", req.user.id)
      .single();

    if (error) throw error;

    res.json({ success: true, profile: data });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Allowed database tables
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

// Read database records (RLS applies)
app.get("/api/data/:table", authenticate, async (req, res) => {
  try {
    const { table } = req.params;

    if (!TABLES.includes(table)) {
      return res.status(400).json({
        error: "Table not allowed."
      });
    }

    const { data, error } = await req.supabase
      .from(table)
      .select("*")
      .limit(1000);

    if (error) throw error;

    res.json({ success: true, data });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Database health / connection test
app.get("/api/database-test", authenticate, async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from("profiles")
      .select("id")
      .eq("id", req.user.id)
      .single();

    if (error) throw error;

    res.json({
      success: true,
      message: "Supabase connection successful.",
      user: data.id
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Logout
app.post("/api/logout", authenticate, async (req, res) => {
  try {
    const { error } = await req.supabase.auth.signOut();
    if (error) throw error;

    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Unknown routes
app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Fashion Hub backend running on port ${PORT}`);
});
