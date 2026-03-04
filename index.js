const express = require('express');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken'); 
const path = require('path');

const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',
  database: 'comment_database',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const app = express();
const port = 3000;
const SECRET_KEY = "kunci_rahasia_belajar_jwt"; 

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));


// --- MIDDLEWARE ---

const loggerMiddleware = (req, res, next) => {
    console.log(`[${new Date().toISOString()}] - Method: ${req.method} - URL: ${req.originalUrl}`);
    next(); 
};
app.use(loggerMiddleware);

const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; 

    if (!token) return res.status(401).json({ message: "Akses ditolak." });

    jwt.verify(token, SECRET_KEY, (err, decodedData) => {
        if (err) return res.status(403).json({ message: "Token tidak valid." });
        req.user = decodedData; 
        next();
    });
};

const isAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ message: "Akses ditolak. Hanya Admin." });
    }
    next();
};


// --- ROUTE HALAMAN HTML ---
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));
app.get('/user', (req, res) => res.sendFile(path.join(__dirname, 'public', 'user.html')));
app.get('/setting', (req, res) => res.sendFile(path.join(__dirname, 'public', 'setting.html')));


// --- ENDPOINT API ---

app.post('/auth/register', async (req, res) => {
    // ... (Sama seperti sebelumnya) ...
    try {
        const { name, email, password, role } = req.body;
        if (!email || !password) return res.status(400).json({ message: "Email dan password wajib diisi" });

        const userRole = role || 'user'; 
        await pool.query(
            'INSERT INTO user (name, email, password, role) VALUES (?, ?, ?, ?)',
            [name, email, password, userRole]
        );
        res.status(201).json({ message: "Registrasi berhasil, silakan login." });
    } catch (error) {
        if(error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: "Email sudah terdaftar" });
        res.status(500).json({ error: "Gagal register" });
    }
});

// GET USERS (Menampilkan role_id juga)
app.get('/admin/users', authenticateToken, isAdmin, async (req, res) => {
    try {
        const [results] = await pool.query('SELECT id, name, email, role, role_id FROM user');
        res.status(200).json(results);
    } catch (error) {
        res.status(500).json({ error: "Gagal mengambil data user" });
    }
});

// BARU: POST USER (Hanya Admin yang bisa tambah user dari dashboard)
app.post('/admin/users', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { name, email, password, role, role_id } = req.body;
        if (!email || !password) return res.status(400).json({ message: "Email dan password wajib diisi" });

        const userRole = role || 'user'; 
        // Otomatis assign role_id jika tidak diisi: Admin=1, User=2
        const userRoleId = role_id || (userRole === 'admin' ? 1 : 2); 

        await pool.query(
            'INSERT INTO user (name, email, password, role, role_id) VALUES (?, ?, ?, ?, ?)',
            [name, email, password, userRole, userRoleId]
        );

        res.status(201).json({ message: "User baru berhasil ditambahkan!" });
    } catch (error) {
        if(error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: "Email sudah terdaftar" });
        res.status(500).json({ error: "Gagal menambah user" });
    }
});

app.post('/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const [users] = await pool.query('SELECT * FROM user WHERE email = ?', [email]);
        if (users.length === 0) return res.status(401).json({ message: "Email atau password salah" });

        const user = users[0];

        if (password !== user.password) {
            return res.status(401).json({ message: "Email atau password salah" });
        }

        // Sekarang kita cukup menyimpan ID dan Role ke dalam token (karena nama akan ditarik dari DB)
        const token = jwt.sign(
            { id: user.id, role: user.role }, 
            SECRET_KEY, 
            { expiresIn: '1h' } 
        );

        res.status(200).json({ message: "Login berhasil", token: token });
    } catch (error) {
        res.status(500).json({ error: "Gagal login" });
    }
});

// BARU: Endpoint untuk mengambil profil user yang sedang login dari DATABASE
app.get('/api/me', authenticateToken, async (req, res) => {
    try {
        // req.user.id didapat dari token JWT yang dikirimkan oleh Frontend
        const [users] = await pool.query('SELECT id, name, email, role FROM user WHERE id = ?', [req.user.id]);
        
        if (users.length === 0) return res.status(404).json({ message: "User tidak ditemukan" });
        
        // Kirim data user dari database ke frontend
        res.status(200).json(users[0]);
    } catch (error) {
        res.status(500).json({ error: "Gagal mengambil profil" });
    }
});

app.get('/admin/users', authenticateToken, isAdmin, async (req, res) => {
    // ... (Sama seperti sebelumnya) ...
    try {
        const [results] = await pool.query('SELECT id, name, email, role FROM user');
        res.status(200).json(results);
    } catch (error) {
        res.status(500).json({ error: "Gagal mengambil data user" });
    }
});

app.listen(port, () => {
  console.log(`Server berjalan di http://localhost:${port}`);
});