const db = require("../config/db");
const {
  sendClaimStatusEmail,
  sendNewClaimNotificationToAdmin,
} = require("../utils/mailer");

// ─── GET ALL CLAIMS ───────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const { status, search } = req.query;

    let sql = `
      SELECT c.*, u.name AS reporter_name, u.email AS reporter_email
      FROM claims c
      JOIN users u ON c.reported_by = u.id
      WHERE 1=1
    `;
    const params = [];

    // Regular users only see their own claims
    if (req.user.role !== "admin") {
      sql += " AND c.reported_by = ?";
      params.push(req.user.id);
    }

    if (status) {
      sql += " AND c.status = ?";
      params.push(status);
    }
    if (search) {
      sql +=
        " AND (c.item_name LIKE ? OR c.claimant_name LIKE ? OR c.claimant_email LIKE ?)";
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    sql += " ORDER BY c.created_at DESC";

    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Get claims error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ─── GET ONE CLAIM ────────────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT c.*, u.name AS reporter_name, u.email AS reporter_email
       FROM claims c
       JOIN users u ON c.reported_by = u.id
       WHERE c.id = ?`,
      [req.params.id],
    );
    if (rows.length === 0)
      return res
        .status(404)
        .json({ success: false, message: "Claim not found." });

    // Non-admin users can only view their own claims
    if (req.user.role !== "admin" && rows[0].reported_by !== req.user.id)
      return res
        .status(403)
        .json({ success: false, message: "Access denied." });

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error("Get one claim error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ─── CREATE CLAIM ─────────────────────────────────────────────
exports.create = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const {
      item_name,
      item_type,
      lost_item_id,
      found_item_id,
      claimant_name,
      location,
      claim_date,
      description,
      proof_image,
    } = req.body;

    if (!item_name || !claimant_name || !description)
      return res.status(400).json({
        success: false,
        message: "Item name, claimant name, and description are required.",
      });

    // ── BEGIN TRANSACTION ──────────────────────────────────────
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO claims
       (item_name, item_type, lost_item_id, found_item_id, claimant_name, claimant_email,
        location, claim_date, description, proof_image, status, reported_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        item_name,
        item_type || "found",
        lost_item_id || null,
        found_item_id || null,
        claimant_name,
        req.user.email,
        location || null,
        claim_date || null,
        description,
        proof_image || null,
        req.user.id,
      ],
    );

    const adminEmail = process.env.MAIL_USER;

    // Insert in-app notification inside the same transaction
    await conn.query(
      `INSERT INTO notifications (message, status, type, recipient_email)
       VALUES (?, 'pending', 'claims', ?)`,
      [
        `New claim request for "${item_name}" by ${req.user.email}`,
        adminEmail || null,
      ],
    );

    // ── COMMIT — both rows saved or neither ───────────────────
    await conn.commit();

    // Email is fire-and-forget; outside the transaction intentionally
    if (adminEmail) {
      sendNewClaimNotificationToAdmin(
        adminEmail,
        req.user.email,
        item_name,
      ).catch((err) => console.error("Claim email notify error:", err.message));
    }

    res.status(201).json({
      success: true,
      message: "Claim submitted successfully. Admin will review your request.",
      id: result.insertId,
    });
  } catch (err) {
    await conn.rollback(); // undo everything if any step failed
    console.error("Create claim error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  } finally {
    conn.release(); // always return the connection to the pool
  }
};

// ─── UPDATE CLAIM STATUS (admin) ──────────────────────────────────
exports.updateStatus = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { id } = req.params;
    const { status, note } = req.body;

    const allowed = ["pending", "approved", "rejected", "claimed"];
    if (!allowed.includes(status))
      return res
        .status(400)
        .json({ success: false, message: "Invalid status value." });

    // Fetch claim + user details BEFORE starting the transaction
    // (read-only, no need to lock at this point)
    const [rows] = await db.query(
      "SELECT c.*, u.email AS user_email, u.name AS user_name FROM claims c JOIN users u ON c.reported_by = u.id WHERE c.id = ?",
      [id],
    );
    if (rows.length === 0)
      return res
        .status(404)
        .json({ success: false, message: "Claim not found." });

    const claim = rows[0];

    // ── BEGIN TRANSACTION ────────────────────────────────────
    // All four writes below are atomic: either all succeed or all roll back.
    await conn.beginTransaction();

    // 1. Update claim status
    await conn.query("UPDATE claims SET status = ? WHERE id = ?", [status, id]);

    // 2. Mirror status onto the linked found/lost item
    if (claim.found_item_id) {
      const itemStatus =
        status === "claimed"
          ? "claimed"
          : status === "approved"
            ? "unclaimed"
            : "pending";
      await conn.query("UPDATE found_items SET status = ? WHERE id = ?", [
        itemStatus,
        claim.found_item_id,
      ]);
    }
    if (claim.lost_item_id) {
      await conn.query("UPDATE lost_items SET status = ? WHERE id = ?", [
        status,
        claim.lost_item_id,
      ]);
    }

    // 3. Insert in-app notification for the claimant
    const statusMessages = {
      approved: `✅ Your claim for "${claim.item_name}" has been APPROVED. Please visit the office to collect your item.`,
      rejected: `❌ Your claim for "${claim.item_name}" has been REJECTED. Please provide additional proof.`,
      claimed: `📦 Transaction Complete: You have successfully claimed "${claim.item_name}".`,
    };
    if (statusMessages[status]) {
      await conn.query(
        `INSERT INTO notifications (message, status, type, recipient_email)
         VALUES (?, ?, 'claims', ?)`,
        [
          statusMessages[status],
          status === "rejected" ? "rejected" : "success",
          claim.user_email,
        ],
      );
    }

    // ── COMMIT — all four writes land together or not at all ──
    await conn.commit();

    // Email is fire-and-forget and intentionally outside the transaction
    // (SMTP failure must never roll back a DB status change)
    sendClaimStatusEmail(
      claim.user_email,
      claim.user_name,
      claim.item_name,
      status,
      note,
    ).catch((err) => console.error("Claim status email error:", err.message));

    res.json({
      success: true,
      message: `Claim status updated to "${status}".`,
    });
  } catch (err) {
    await conn.rollback(); // undo every write if anything failed
    console.error("Update claim status error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  } finally {
    conn.release(); // always return connection to the pool
  }
};

// ─── DELETE CLAIM ─────────────────────────────────────────────
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== "admin") {
      const [rows] = await db.query(
        "SELECT reported_by, status FROM claims WHERE id = ?",
        [id],
      );
      if (rows.length === 0)
        return res
          .status(404)
          .json({ success: false, message: "Claim not found." });
      if (rows[0].reported_by !== req.user.id)
        return res
          .status(403)
          .json({ success: false, message: "Not authorized." });
      if (rows[0].status !== "pending")
        return res.status(400).json({
          success: false,
          message: "Only pending claims can be cancelled.",
        });
    }

    await db.query("DELETE FROM claims WHERE id = ?", [id]);
    res.json({ success: true, message: "Claim deleted successfully." });
  } catch (err) {
    console.error("Delete claim error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  }
};
