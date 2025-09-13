const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');
const bodyParser = require('body-parser');
const Database = require('better-sqlite3');

const DB_FILE = process.env.DB_FILE || 'database.db';
const db = new Database(DB_FILE);

// Cria tabelas se não existirem
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  cost REAL NOT NULL,
  price REAL NOT NULL
);
`);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'trocalheia123',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// 👉 Servindo arquivos direto da raiz
app.use(express.static(__dirname));

function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

// --- Rotas de autenticação ---
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username e password required' });
  try {
    const hash = await bcrypt.hash(password, 10);
    const stmt = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
    const info = stmt.run(username, hash);
    req.session.userId = info.lastInsertRowid;
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(400).json({ error: 'Usuário já existe' });
    } else {
      res.status(500).json({ error: 'Erro no servidor' });
    }
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const row = db.prepare('SELECT id, password_hash FROM users WHERE username = ?').get(username);
  if (!row) return res.status(400).json({ error: 'Usuário ou senha inválidos' });
  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) return res.status(400).json({ error: 'Usuário ou senha inválidos' });
  req.session.userId = row.id;
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// --- Rotas de produtos (protegidas) ---
app.get('/api/products', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT id, name, cost, price FROM products ORDER BY name COLLATE NOCASE').all();
  res.json(rows);
});

app.post('/api/products', requireAuth, (req, res) => {
  const { name, cost, price } = req.body;
  if (!name || cost == null || price == null) return res.status(400).json({ error: 'Campos inválidos' });
  try {
    const stmt = db.prepare('INSERT INTO products (name, cost, price) VALUES (?, ?, ?)');
    const info = stmt.run(name.trim(), parseFloat(cost), parseFloat(price));
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(400).json({ error: 'Produto já existe' });
    } else {
      res.status(500).json({ error: 'Erro ao inserir' });
    }
  }
});

app.put('/api/products/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { name, cost, price } = req.body;
  if (!id || !name || cost == null || price == null) return res.status(400).json({ error: 'Campos inválidos' });
  try {
    const stmt = db.prepare('UPDATE products SET name = ?, cost = ?, price = ? WHERE id = ?');
    const info = stmt.run(name.trim(), parseFloat(cost), parseFloat(price), id);
    if (info.changes === 0) return res.status(404).json({ error: 'Produto não encontrado' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar' });
  }
});

app.delete('/api/products/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const stmt = db.prepare('DELETE FROM products WHERE id = ?');
  const info = stmt.run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Produto não encontrado' });
  res.json({ ok: true });
});

app.get('/api/search', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  const rows = db.prepare('SELECT id, name, cost, price FROM products WHERE name LIKE ? ORDER BY name COLLATE NOCASE')
                 .all(`%${q}%`);
  res.json(rows);
});

app.get('/api/report', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT id, name, cost, price FROM products ORDER BY name COLLATE NOCASE').all();
  res.json(rows);
});

// 👉 Fallback: sempre retorna index.html da raiz
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
