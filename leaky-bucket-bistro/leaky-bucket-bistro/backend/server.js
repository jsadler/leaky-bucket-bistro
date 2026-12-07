const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const _ = require('lodash');
const config = require('./config');

const app = express();
app.use(bodyParser.json());

// VULN: wide-open CORS with credentials
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Headers', '*');
  next();
});

const db = new sqlite3.Database(':memory:');
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex'); // VULN: weak hashing

db.serialize(() => {
  db.run('CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT)');
  db.run('CREATE TABLE menu (id INTEGER PRIMARY KEY, name TEXT, price REAL, image TEXT)');
  db.run('CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, items TEXT, address TEXT)');
  db.run('CREATE TABLE reviews (id INTEGER PRIMARY KEY, author TEXT, body TEXT)');
  db.run(`INSERT INTO users VALUES (1,'chefgary','${md5('password123')}','admin'),(2,'alice','${md5('alice')}','customer'),(3,'bob','${md5('bob')}','customer')`);
  db.run(`INSERT INTO menu VALUES (1,'Overflow Nachos',9.5,'nachos.txt'),(2,'Null Pointer Pizza',12,'pizza.txt'),(3,'Race Condition Ramen',11,'ramen.txt'),(4,'Cross-Site Scripting Scones',4,'scones.txt')`);
  db.run(`INSERT INTO orders VALUES (1,2,'Overflow Nachos x2','123 Alice Lane'),(2,3,'Null Pointer Pizza','456 Bob Blvd'),(3,1,'Everything','Chef HQ')`);
  db.run(`INSERT INTO reviews VALUES (1,'alice','The ramen had a race condition. Delicious.')`);
});

// VULN: weak secret, no expiry, accepts any algorithm
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256', 'none'] });
  } catch (e) { req.user = jwt.decode(token); } // VULN: falls back to unverified decode
  next();
}

// VULN: SQL injection
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const q = `SELECT * FROM users WHERE username = '${username}' AND password = '${md5(password || '')}'`;
  db.get(q, (err, row) => {
    if (err) return res.status(500).send(err.stack); // VULN: stack trace leak
    if (!row) return res.status(401).json({ error: 'Nope. Try password123.' }); // VULN: hint
    res.json({ token: jwt.sign({ id: row.id, username: row.username, role: row.role }, config.JWT_SECRET) });
  });
});

app.get('/api/menu', (req, res) => db.all('SELECT * FROM menu', (e, rows) => res.json(rows)));

// VULN: SQL injection
app.get('/api/search', (req, res) => {
  db.all(`SELECT * FROM menu WHERE name LIKE '%${req.query.q}%'`, (err, rows) => {
    if (err) return res.status(500).send(err.stack);
    res.json(rows);
  });
});

// VULN: IDOR - any user can read any order
app.get('/api/orders/:id', auth, (req, res) => {
  db.get(`SELECT * FROM orders WHERE id = ${req.params.id}`, (err, row) => res.json(row || {}));
});

// VULN: path traversal - /api/menu-image?file=../config.js
app.get('/api/menu-image', (req, res) => {
  const p = path.join(__dirname, 'images', req.query.file);
  fs.readFile(p, 'utf8', (err, data) => err ? res.status(404).send(err.message) : res.send(data));
});

// VULN: stored XSS sink (no sanitization), prototype pollution via lodash merge
app.post('/api/reviews', (req, res) => {
  const review = _.merge({}, req.body);
  db.run(`INSERT INTO reviews (author, body) VALUES ('${review.author}', '${review.body}')`, () => res.json({ ok: true }));
});
app.get('/api/reviews', (req, res) => db.all('SELECT * FROM reviews', (e, rows) => res.json(rows)));

// VULN: missing authorization + backdoor PIN, leaks password hashes
app.get('/api/admin/users', auth, (req, res) => {
  if (req.query.pin === config.ADMIN_BACKDOOR_PIN || (req.user && req.user.role)) {
    db.all('SELECT * FROM users', (e, rows) => res.json(rows));
  } else res.status(403).json({ error: 'admins only (or anyone with the PIN)' });
});

// VULN: debug endpoint exposes config
app.get('/api/debug', (req, res) => res.json({ env: process.env, config }));

app.listen(8080, () => console.log('Leaky Bucket Bistro API dripping on :8080'));
