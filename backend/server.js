require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const db = require("./config/db");

// Route Imports
const authRoutes = require("./routes/auth");
const lostItemRoutes = require("./routes/lostItems");
const foundItemRoutes = require("./routes/foundItems");
const claimRoutes = require("./routes/claims");
const notificationRoutes = require("./routes/notifications");
const emailRoutes = require("./routes/email");

const app = express();

// ─── Middleware ───────────────────────────────────────────────
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:4200",
    credentials: true,
  }),
);
app.use(express.json({ limit: "20mb" })); // allow base64 images
app.use(express.urlencoded({ extended: true, limit: "20mb" }));

// Static uploads folder (if you switch to disk storage later)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ─── Routes ──────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/lost-items", lostItemRoutes);
app.use("/api/found-items", foundItemRoutes);
app.use("/api/claims", claimRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/email", emailRoutes);

// ─── Health check ─────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", message: "Lost & Found API is running" });
});

// ─── 404 handler ──────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// ─── Global error handler ─────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

// ─── Auto-create database + all tables on startup ──────────────────────
async function initDatabase() {
  const mysql = require("mysql2/promise");
  const dbName = process.env.DB_NAME || "lost_found_db";
  let tempConn;

  try {
    // Step 1: Connect WITHOUT specifying the database so we can create it
    tempConn = await mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      port: parseInt(process.env.DB_PORT || "3306"),
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
    });

    await tempConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\`
       CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await tempConn.query(`USE \`${dbName}\``);
    console.log(`\u2705  Database \`${dbName}\` ready`);

    // Step 2: Create all tables in dependency order
    // ── users (no FK deps) ──────────────────────────────────────
    await tempConn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id             INT          PRIMARY KEY AUTO_INCREMENT,
        name           VARCHAR(100) NOT NULL,
        email          VARCHAR(150) UNIQUE NOT NULL,
        password       VARCHAR(255) NOT NULL,
        role           ENUM('user','admin') DEFAULT 'user',
        profile_image  LONGTEXT     DEFAULT NULL,
        google_id      VARCHAR(255) DEFAULT NULL,
        google_picture VARCHAR(500) DEFAULT NULL,
        created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ── lost_items (FK: users) ──────────────────────────────────
    await tempConn.query(`
      CREATE TABLE IF NOT EXISTS lost_items (
        id          INT          PRIMARY KEY AUTO_INCREMENT,
        name        VARCHAR(150) NOT NULL,
        category    VARCHAR(80)  NOT NULL,
        location    VARCHAR(150) NOT NULL,
        date        DATE         NOT NULL,
        description TEXT,
        photo       LONGTEXT     DEFAULT NULL,
        status      ENUM('pending','approved','rejected','claimed') DEFAULT 'pending',
        reported_by INT          NOT NULL,
        created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_lost_status (status),
        INDEX idx_lost_reported_by (reported_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ── found_items (FK: users) ─────────────────────────────────
    await tempConn.query(`
      CREATE TABLE IF NOT EXISTS found_items (
        id          INT          PRIMARY KEY AUTO_INCREMENT,
        name        VARCHAR(150) NOT NULL,
        category    VARCHAR(80)  NOT NULL,
        location    VARCHAR(150) NOT NULL,
        date        DATE         NOT NULL,
        description TEXT,
        photo       LONGTEXT     DEFAULT NULL,
        status      ENUM('pending','unclaimed','claimed') DEFAULT 'pending',
        reported_by INT          NOT NULL,
        created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_found_status (status),
        INDEX idx_found_reported_by (reported_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ── claims (FK: users, lost_items, found_items) ─────────────
    await tempConn.query(`
      CREATE TABLE IF NOT EXISTS claims (
        id             INT          PRIMARY KEY AUTO_INCREMENT,
        item_name      VARCHAR(150) NOT NULL,
        item_type      ENUM('lost','found') NOT NULL DEFAULT 'found',
        lost_item_id   INT          DEFAULT NULL,
        found_item_id  INT          DEFAULT NULL,
        claimant_name  VARCHAR(100) NOT NULL,
        claimant_email VARCHAR(150) NOT NULL,
        location       VARCHAR(150) DEFAULT NULL,
        claim_date     DATE         DEFAULT NULL,
        description    TEXT,
        proof_image    LONGTEXT     DEFAULT NULL,
        status         ENUM('pending','approved','rejected','claimed') DEFAULT 'pending',
        reported_by    INT          NOT NULL,
        created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (reported_by)   REFERENCES users(id)       ON DELETE CASCADE,
        FOREIGN KEY (lost_item_id)  REFERENCES lost_items(id)  ON DELETE SET NULL,
        FOREIGN KEY (found_item_id) REFERENCES found_items(id) ON DELETE SET NULL,
        INDEX idx_claims_status (status),
        INDEX idx_claims_reported_by (reported_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ── notifications (no FK deps) ──────────────────────────────
    await tempConn.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id              INT          PRIMARY KEY AUTO_INCREMENT,
        message         TEXT         NOT NULL,
        status          ENUM('pending','success','rejected') DEFAULT 'pending',
        type            VARCHAR(60)  DEFAULT 'general',
        recipient_email VARCHAR(150) DEFAULT NULL,
        is_read         TINYINT(1)   DEFAULT 0,
        created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_notif_recipient (recipient_email),
        INDEX idx_notif_read (is_read)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ── password_resets (no FK deps) ────────────────────────────
    await tempConn.query(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id         INT          PRIMARY KEY AUTO_INCREMENT,
        email      VARCHAR(150) NOT NULL,
        token      VARCHAR(64)  UNIQUE NOT NULL,
        expires_at TIMESTAMP    NOT NULL,
        created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pr_token (token),
        INDEX idx_pr_email (email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    console.log("✅  All tables ready");

    // Step 3: Seed default admin (bcrypt of "admin123")
    await tempConn.query(`
      INSERT IGNORE INTO users (name, email, password, role) VALUES
      ('Administrator', 'admin@lostfound.com',
       '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lFDW', 'admin')
    `);

    console.log("✅  MySQL connected successfully");
    await tempConn.end();
  } catch (err) {
    console.error("❌  MySQL init failed:", err.message);
    console.error("   Possible causes:");
    console.error(
      "   1. MySQL is not running — start it via XAMPP, MySQL Workbench, or Services",
    );
    console.error("   2. Wrong DB_USER / DB_PASSWORD in backend/.env");
    console.error("   3. Wrong DB_HOST or DB_PORT in backend/.env");
    if (tempConn) {
      try {
        await tempConn.end();
      } catch (_) {}
    }
  }
}

// ─── Start Server ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
  console.log(`\n🚀  Lost & Found API running at http://localhost:${PORT}`);
  await initDatabase();
});
