const express = require('express');
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',
  database: 'comment_database',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const app = express();
app.use(express.json());
const port = 3000;

// Endpoint Root
app.get('/', (req, res) => {
  res.send('Hello World!');
});

// Endpoint Health Check
app.get('/health', (req, res) => {
  const healthData = {
    status: "OK",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    node_version: process.version,
    memory_usage: process.memoryUsage().rss
  };
  res.status(200).json(healthData);
});

// GET - List User
app.get('/user', async (req, res) => {
  try {
    const [results] = await pool.query('SELECT * FROM user');
    res.status(200).json(results);
  } catch (error) {
    console.error("Error mengambil data user:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan saat memanggil database" });
  }
});

// POST - Create User dengan Pengecekan Duplikat
app.post('/user', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: "Nama harus diisi" });

    // 1. Cek apakah user dengan nama tersebut sudah ada
    const [existingUser] = await pool.query('SELECT * FROM user WHERE name = ?', [name]);

    if (existingUser.length > 0) {
      // Jika ditemukan, kirim status 409 (Conflict)
      return res.status(409).json({ 
        message: "User sudah terdaftar",
        user: existingUser[0] 
      });
    }

    // 2. Jika belum ada, baru lakukan insert
    const [insert] = await pool.query('INSERT INTO user (name) VALUES (?)', [name]);
    
    // 3. Ambil data yang baru saja dibuat
    const [user] = await pool.query('SELECT * FROM user WHERE id = ?', [insert.insertId]);

    res.status(201).json({
      message: "User berhasil ditambahkan",
      user: user[0]
    });
    
  } catch (error) {
    console.error("Error pada POST user:", error.message);
    res.status(500).json({ error: "Gagal menambah user" });
  }
});

// DELETE - Remove User (Revisi: Response Body Lengkap)
app.delete('/user/:id', async (req, res) => {
  try {
    const { id } = req.params; // Destructuring konsisten
    
    // Ambil data sebelum dihapus untuk dikembalikan sebagai response body
    const [user] = await pool.query('SELECT * FROM user WHERE id = ?', [id]);
    
    const [result] = await pool.query('DELETE FROM user WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "User tidak ditemukan" });
    }

    // Mengirimkan data yang berhasil dihapus sebagai bukti
    res.status(200).json({ 
      message: "User berhasil dihapus",
      deletedData: user[0] 
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Gagal menghapus user" });
  }
});

// PUT - Update User (Revisi: Destructuring Konsisten)
app.put('/user/:id', async (req, res) => {
  try {
    const { id } = req.params; // Destructuring konsisten
    const { name } = req.body;

    const [result] = await pool.query(
      'UPDATE user SET name = ? WHERE id = ?',
      [name, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "User tidak ditemukan" });
    }

    const [updatedUser] = await pool.query('SELECT * FROM user WHERE id = ?', [id]);

    res.status(200).json({
      message: "Data berhasil diperbarui",
      user: updatedUser[0]
    });
  } catch (error) {
    console.error("Error mengupdate data user:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan saat memproses data" });
  }
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});

// --- CRUD COMMENT ---

// 1. GET - Mengambil semua komentar (dengan JOIN untuk mendapatkan nama user)
app.get('/comment', async (req, res) => {
  try {
    // Menggunakan JOIN agar kita tahu siapa penulis komentarnya, bukan cuma ID-nya
    const query = `
      SELECT comment.id, comment.comment, comment.createdAt, user.name as author 
      FROM comment 
      JOIN user ON comment.userID = user.id
    `;
    const [results] = await pool.query(query);
    res.status(200).json(results);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Gagal mengambil data komentar" });
  }
});

// 2. POST - Membuat komentar baru (dengan validasi userID)
app.post('/comment', async (req, res) => {
  try {
    const { comment, userID } = req.body;

    // Validasi input kosong
    if (!comment || !userID) {
      return res.status(400).json({ error: "Comment dan userID harus diisi" });
    }

    // Cek apakah userID tersebut benar-benar ada di tabel user
    const [userExists] = await pool.query('SELECT id FROM user WHERE id = ?', [userID]);
    if (userExists.length === 0) {
      return res.status(404).json({ error: "User tidak ditemukan. Tidak bisa membuat komentar." });
    }

    // Simpan komentar
    const [result] = await pool.query(
      'INSERT INTO comment (comment, userID) VALUES (?, ?)', 
      [comment, userID]
    );

    const [newComment] = await pool.query('SELECT * FROM comment WHERE id = ?', [result.insertId]);
    res.status(201).json({
      message: "Komentar berhasil ditambahkan",
      data: newComment[0]
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Gagal menambahkan komentar" });
  }
});

// 3. PUT - Mengupdate isi komentar
app.put('/comment/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;

    const [result] = await pool.query(
      'UPDATE comment SET comment = ? WHERE id = ?', 
      [comment, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Komentar tidak ditemukan" });
    }

    const [updated] = await pool.query('SELECT * FROM comment WHERE id = ?', [id]);
    res.status(200).json({
      message: "Komentar berhasil diperbarui",
      data: updated[0]
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Gagal memperbarui komentar" });
  }
});

// 4. DELETE - Menghapus komentar
app.delete('/comment/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Ambil data sebelum dihapus untuk respons
    const [data] = await pool.query('SELECT * FROM comment WHERE id = ?', [id]);
    const [result] = await pool.query('DELETE FROM comment WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Komentar tidak ditemukan" });
    }

    res.status(200).json({
      message: "Komentar berhasil dihapus",
      deletedData: data[0]
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Gagal menghapus komentar" });
  }
});