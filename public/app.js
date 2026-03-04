// public/app.js

const sidebar = document.getElementById('global-sidebar');
const appContent = document.getElementById('app-content');

// --- 1. INISIALISASI APLIKASI ---
function init() {
    const token = localStorage.getItem('token');
    if (token) {
        // Jika punya token, munculkan sidebar dan buka dashboard
        sidebar.style.display = 'flex';
        navigate('dashboard');
    } else {
        // Jika tidak ada token, sembunyikan sidebar dan buka login
        sidebar.style.display = 'none';
        navigate('login');
    }
}

// --- 2. FUNGSI NAVIGASI (Pindah Halaman) ---
function navigate(pageName) {
    // Mewarnai menu sidebar yang sedang aktif
    document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));
    const activeLink = document.getElementById('nav-' + pageName);
    if (activeLink) activeLink.classList.add('active');

    // Mengambil file HTML dari folder pages/
    fetch(`/pages/${pageName}.html`)
        .then(response => response.text())
        .then(html => {
            appContent.innerHTML = html; // Masukkan HTML ke dalam wadah
            
            // Jalankan fungsi spesifik sesuai halaman yang dibuka
            if (pageName === 'login') setupLogin();
            if (pageName === 'dashboard') setupDashboard();
            if (pageName === 'user') setupUser();
        });
}

// --- 3. LOGIKA HALAMAN LOGIN ---
function setupLogin() {
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;

        const res = await fetch('/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();

        if (res.ok) {
            localStorage.setItem('token', data.token);
            init(); // Ulangi inisialisasi agar masuk ke dashboard
        } else {
            document.getElementById('login-msg').innerText = data.message;
        }
    });
}

// --- 4. LOGIKA HALAMAN DASHBOARD ---
function setupDashboard() {
    fetch('/api/me', { headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }})
        .then(res => { if(!res.ok) throw new Error(); return res.json(); })
        .then(data => { document.getElementById('welcome-text').innerText = `Welcome, ${data.name || data.email}!`; })
        .catch(logout);
}

// --- 5. LOGIKA HALAMAN DATA USER ---
async function setupUser() {
    const token = localStorage.getItem('token');
    
    // Logika buka tutup form
    const showFormBtn = document.getElementById('showFormBtn');
    const cancelBtn = document.getElementById('cancelBtn');
    const form = document.getElementById('addUserForm');
    
    showFormBtn.addEventListener('click', () => { form.style.display = 'block'; showFormBtn.style.display = 'none'; });
    cancelBtn.addEventListener('click', () => { form.style.display = 'none'; showFormBtn.style.display = 'block'; form.reset(); });

    // Fungsi Ambil Data
    async function loadTable() {
        const res = await fetch('/admin/users', { headers: { 'Authorization': `Bearer ${token}` }});
        if (!res.ok) return document.getElementById('access-denied').style.display = 'block';
        
        document.getElementById('admin-area').style.display = 'block';
        const users = await res.json();
        const tbody = document.querySelector('#userTable tbody');
        tbody.innerHTML = '';
        
        users.forEach((u, i) => {
            tbody.innerHTML += `<tr><td>${i + 1}</td><td>${u.name || '-'}</td><td>${u.email}</td><td><span class="badge">${u.role}</span></td><td>${u.role_id || '-'}</td></tr>`;
        });
    }
    loadTable();

    // Fungsi Tambah User
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {
            name: document.getElementById('add-name').value,
            email: document.getElementById('add-email').value,
            password: document.getElementById('add-password').value,
            role: document.getElementById('add-role').value,
            role_id: document.getElementById('add-role').value === 'admin' ? 1 : 2
        };

        const res = await fetch('/admin/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        
        const msg = document.getElementById('form-msg');
        msg.style.color = res.ok ? "green" : "red";
        msg.innerText = data.message;
        
        if (res.ok) {
            form.reset();
            loadTable();
            setTimeout(() => { form.style.display = 'none'; showFormBtn.style.display = 'block'; msg.innerText = ""; }, 1500);
        }
    });
}

// --- 6. LOGIKA GLOBAL (Sidebar & Logout) ---
document.getElementById('toggleBtn').addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
});

function logout() {
    localStorage.removeItem('token');
    init(); // Akan otomatis menyembunyikan sidebar dan melempar ke halaman login
}

// Jalankan aplikasi pertama kali saat web dibuka
init();
