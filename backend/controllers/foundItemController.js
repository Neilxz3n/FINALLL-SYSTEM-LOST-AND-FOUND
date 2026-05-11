const db = require('../config/db');
const { sendNewItemReportEmail } = require('../utils/mailer');

// ─── GET ALL FOUND ITEMS ──────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const { status, category, search } = req.query;

    let sql = `
      SELECT fi.*, u.name AS reporter_name, u.email AS reporter_email
      FROM found_items fi
      JOIN users u ON fi.reported_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status)   { sql += ' AND fi.status = ?';           params.push(status); }
    if (category) { sql += ' AND fi.category = ?';         params.push(category); }
    if (search)   { sql += ' AND (fi.name LIKE ? OR fi.description LIKE ? OR fi.location LIKE ?)';
                    const like = `%${search}%`;
                    params.push(like, like, like); }

    sql += ' ORDER BY fi.created_at DESC';

    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Get found items error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── GET ONE FOUND ITEM ───────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT fi.*, u.name AS reporter_name, u.email AS reporter_email
       FROM found_items fi
       JOIN users u ON fi.reported_by = u.id
       WHERE fi.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0)
      return res.status(404).json({ success: false, message: 'Found item not found.' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Get one found item error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── CREATE FOUND ITEM ────────────────────────────────────────
exports.create = async (req, res) => {
  try {
    const { name, category, location, date, description, photo } = req.body;

    if (!name || !category || !location || !date)
      return res.status(400).json({ success: false, message: 'Name, category, location, and date are required.' });

    const [result] = await db.query(
      `INSERT INTO found_items (name, category, location, date, description, photo, status, reported_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [name, category, location, date, description || null, photo || null, req.user.id]
    );

    // Notify admin via email (fire-and-forget)
    const adminEmail = process.env.MAIL_USER;
    if (adminEmail) {
      sendNewItemReportEmail(adminEmail, req.user.email, name, 'found').catch(err =>
        console.error('Email notify error:', err.message)
      );
    }

    res.status(201).json({
      success: true,
      message: 'Found item reported successfully.',
      id: result.insertId
    });
  } catch (err) {
    console.error('Create found item error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── UPDATE FOUND ITEM ────────────────────────────────────────
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, category, location, date, description, photo, status } = req.body;

    if (req.user.role !== 'admin') {
      const [rows] = await db.query('SELECT reported_by FROM found_items WHERE id = ?', [id]);
      if (rows.length === 0) return res.status(404).json({ success: false, message: 'Item not found.' });
      if (rows[0].reported_by !== req.user.id)
        return res.status(403).json({ success: false, message: 'Not authorized to edit this item.' });
    }

    await db.query(
      `UPDATE found_items SET name=?, category=?, location=?, date=?, description=?, photo=?, status=?
       WHERE id=?`,
      [name, category, location, date, description || null, photo || null, status || 'pending', id]
    );

    res.json({ success: true, message: 'Found item updated successfully.' });
  } catch (err) {
    console.error('Update found item error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── UPDATE STATUS ONLY (admin) ───────────────────────────────
exports.updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ['pending', 'unclaimed', 'claimed'];
    if (!allowed.includes(status))
      return res.status(400).json({ success: false, message: 'Invalid status value.' });

    await db.query('UPDATE found_items SET status = ? WHERE id = ?', [status, id]);
    res.json({ success: true, message: `Found item status updated to "${status}".` });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── DELETE FOUND ITEM ────────────────────────────────────────
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== 'admin') {
      const [rows] = await db.query('SELECT reported_by FROM found_items WHERE id = ?', [id]);
      if (rows.length === 0) return res.status(404).json({ success: false, message: 'Item not found.' });
      if (rows[0].reported_by !== req.user.id)
        return res.status(403).json({ success: false, message: 'Not authorized to delete this item.' });
    }

    await db.query('DELETE FROM found_items WHERE id = ?', [id]);
    res.json({ success: true, message: 'Found item deleted successfully.' });
  } catch (err) {
    console.error('Delete found item error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};
