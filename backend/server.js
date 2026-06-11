// ============================================================
//  server.js — Express API Server
//  PawMatch AI Pet Adoption — MCA Final Year Project
//  Run:  node server.js
//  URL:  http://localhost:3000
// ============================================================
const express = require('express');
const cors    = require('cors');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const path    = require('path');
const db      = require('./db');

const app        = express();
const PORT       = 3000;
const JWT_SECRET = 'pawmatch_secret_mca_2024';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend/public')));

// ============================================================
//  MIDDLEWARE
// ============================================================
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin')
    return res.status(403).json({ error: 'Admin access required' });
  next();
}

// ============================================================
//  AI MATCHING ALGORITHM
//  Weighted feature scoring — returns score 0-99
// ============================================================
function computeScore(pet, prefs) {
  let score = 0;

  // 1. Pet type match (35 pts)
  if (prefs.type === 'any' || prefs.type === pet.type) score += 35;
  else score += 5;

  // 2. Location proximity (20 pts)
  const userLoc = (prefs.city || '').toLowerCase().trim();
  const petLoc  = (pet.location || '').toLowerCase().trim();
  if (userLoc && (petLoc.includes(userLoc) || userLoc.includes(petLoc.split(' ')[0])))
    score += 20;
  else score += 8;

  // 3. Activity level match (20 pts)
  const acts = ['low', 'medium', 'high'];
  const actDiff = Math.abs(acts.indexOf(pet.activity_level) - acts.indexOf(prefs.activity_level));
  if (actDiff === 0) score += 20;
  else if (actDiff === 1) score += 10;
  else score += 3;

  // 4. Space requirement match (15 pts)
  const spaces = ['small', 'medium', 'large'];
  const spaceDiff = Math.abs(spaces.indexOf(pet.space_needed) - spaces.indexOf(prefs.living_space));
  if (spaceDiff === 0) score += 15;
  else if (spaceDiff === 1) score += 7;
  else score += 2;

  // 5. Vaccinated bonus (5 pts)
  if (pet.vaccinated) score += 5;

  // 6. Available bonus (2 pts)
  if (pet.available) score += 2;

  return Math.min(Math.round(score), 99);
}

// ============================================================
//  AUTH ROUTES
// ============================================================

// POST /api/auth/register
app.post('/api/auth/register', (req, res) => {
  const { name, email, password, phone, city, living_space, activity_level } = req.body;

  if (!name || !email || !password)
    return res.status(400).json({ error: 'Name, email and password are required' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(400).json({ error: 'Email is already registered' });

  const hash   = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (name,email,password,phone,city,living_space,activity_level)
    VALUES (?,?,?,?,?,?,?)
  `).run(name, email, hash, phone || null, city || null,
         living_space || 'medium', activity_level || 'medium');

  const user  = db.prepare('SELECT id,name,email,role,city,living_space,activity_level FROM users WHERE id=?').get(result.lastInsertRowid);
  const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user });
});

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Email and password required' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid email or password' });

  const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
  const { password: _, ...safe } = user;
  res.json({ token, user: safe });
});

// GET /api/auth/me
app.get('/api/auth/me', auth, (req, res) => {
  const user = db.prepare(
    'SELECT id,name,email,role,phone,city,living_space,activity_level,created_at FROM users WHERE id=?'
  ).get(req.user.id);
  res.json(user);
});

// PUT /api/auth/me
app.put('/api/auth/me', auth, (req, res) => {
  const { name, phone, city, living_space, activity_level } = req.body;
  db.prepare(`
    UPDATE users SET name=?,phone=?,city=?,living_space=?,activity_level=? WHERE id=?
  `).run(name, phone || null, city || null, living_space, activity_level, req.user.id);

  // Update cached user object
  const updated = db.prepare('SELECT id,name,email,role,city,living_space,activity_level FROM users WHERE id=?').get(req.user.id);
  res.json({ message: 'Profile updated', user: updated });
});

// ============================================================
//  PET ROUTES
// ============================================================

// GET /api/pets  (public — list all, supports ?type=dog&available=true&search=xxx)
app.get('/api/pets', (req, res) => {
  const { type, available, search } = req.query;
  let query  = 'SELECT * FROM pets WHERE 1=1';
  const args = [];

  if (type && type !== 'any') { query += ' AND type = ?'; args.push(type); }
  if (available !== undefined) { query += ' AND available = ?'; args.push(available === 'true' ? 1 : 0); }
  if (search) {
    query += ' AND (name LIKE ? OR breed LIKE ? OR location LIKE ?)';
    args.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  query += ' ORDER BY created_at DESC';
  res.json(db.prepare(query).all(...args));
});

// GET /api/pets/recommend/me  (AI recommendations based on user profile)
app.get('/api/pets/recommend/me', auth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  const pets = db.prepare('SELECT * FROM pets WHERE available = 1').all();
  const scored = pets
    .map(p => ({ ...p, score: computeScore(p, user) }))
    .sort((a, b) => b.score - a.score);
  res.json(scored);
});

// POST /api/pets/recommend/custom  (AI recommendations with custom prefs)
app.post('/api/pets/recommend/custom', auth, (req, res) => {
  const prefs  = req.body;
  const pets   = db.prepare('SELECT * FROM pets WHERE available = 1').all();
  const scored = pets
    .map(p => ({ ...p, score: computeScore(p, prefs) }))
    .sort((a, b) => b.score - a.score);
  res.json(scored);
});

// GET /api/pets/:id
app.get('/api/pets/:id', (req, res) => {
  const pet = db.prepare('SELECT * FROM pets WHERE id = ?').get(req.params.id);
  if (!pet) return res.status(404).json({ error: 'Pet not found' });
  res.json(pet);
});

// POST /api/pets  (admin only)
app.post('/api/pets', auth, adminOnly, (req, res) => {
  const {
    pet_code, name, type, breed, age, color, weight, health,
    vaccinated, neutered, available, location,
    activity_level, space_needed, description, traits, emoji, bg_color
  } = req.body;

  if (!name || !type || !breed || !age)
    return res.status(400).json({ error: 'name, type, breed and age are required' });

  const code   = pet_code || 'P' + Date.now();
  const result = db.prepare(`
    INSERT INTO pets
      (pet_code,name,type,breed,age,color,weight,health,vaccinated,neutered,
       available,location,activity_level,space_needed,description,traits,emoji,bg_color)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    code, name, type, breed, parseFloat(age),
    color || '', weight || '', health || 'Good',
    vaccinated ? 1 : 0, neutered ? 1 : 0,
    available !== false ? 1 : 0,
    location || 'Hyderabad',
    activity_level || 'medium', space_needed || 'medium',
    description || '', traits || '', emoji || '🐾', bg_color || '#fff8e8'
  );
  res.json({ id: result.lastInsertRowid, message: 'Pet added successfully' });
});

// PUT /api/pets/:id  (admin only)
app.put('/api/pets/:id', auth, adminOnly, (req, res) => {
  const {
    name, type, breed, age, color, weight, health,
    vaccinated, neutered, available, location,
    activity_level, space_needed, description, traits, emoji
  } = req.body;

  db.prepare(`
    UPDATE pets SET
      name=?,type=?,breed=?,age=?,color=?,weight=?,health=?,
      vaccinated=?,neutered=?,available=?,location=?,
      activity_level=?,space_needed=?,description=?,traits=?,emoji=?,
      updated_at=datetime('now')
    WHERE id=?
  `).run(
    name, type, breed, parseFloat(age), color, weight, health,
    vaccinated ? 1 : 0, neutered ? 1 : 0, available ? 1 : 0,
    location, activity_level, space_needed,
    description, traits, emoji, req.params.id
  );
  res.json({ message: 'Pet updated successfully' });
});

// DELETE /api/pets/:id  (admin only)
app.delete('/api/pets/:id', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM pets WHERE id=?').run(req.params.id);
  res.json({ message: 'Pet deleted successfully' });
});

// ============================================================
//  ADOPTION REQUEST ROUTES
// ============================================================

// POST /api/requests  (user submits adoption request)
app.post('/api/requests', auth, (req, res) => {
  const { pet_id, message, match_score } = req.body;

  const pet = db.prepare('SELECT * FROM pets WHERE id=?').get(pet_id);
  if (!pet) return res.status(404).json({ error: 'Pet not found' });

  const existing = db.prepare(
    'SELECT id FROM adoption_requests WHERE user_id=? AND pet_id=?'
  ).get(req.user.id, pet_id);
  if (existing) return res.status(400).json({ error: 'You already requested to adopt this pet' });

  const result = db.prepare(`
    INSERT INTO adoption_requests (user_id,pet_id,message,match_score) VALUES (?,?,?,?)
  `).run(req.user.id, pet_id, message || '', match_score || 0);

  res.json({ id: result.lastInsertRowid, message: 'Adoption request submitted successfully!' });
});

// GET /api/requests/mine  (user's own requests)
app.get('/api/requests/mine', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT r.*, p.name as pet_name, p.breed, p.emoji, p.bg_color,
           p.location as pet_location
    FROM   adoption_requests r
    JOIN   pets p ON r.pet_id = p.id
    WHERE  r.user_id = ?
    ORDER  BY r.created_at DESC
  `).all(req.user.id);
  res.json(rows);
});

// GET /api/requests  (admin sees all requests)
app.get('/api/requests', auth, adminOnly, (req, res) => {
  const rows = db.prepare(`
    SELECT r.*,
           u.name  as user_name,  u.email as user_email, u.phone as user_phone,
           p.name  as pet_name,   p.breed, p.emoji,
           p.location as pet_location
    FROM   adoption_requests r
    JOIN   users u ON r.user_id = u.id
    JOIN   pets  p ON r.pet_id  = p.id
    ORDER  BY r.created_at DESC
  `).all();
  res.json(rows);
});

// PUT /api/requests/:id  (admin approves or rejects)
app.put('/api/requests/:id', auth, adminOnly, (req, res) => {
  const { status, admin_note } = req.body;

  db.prepare(`
    UPDATE adoption_requests
    SET    status=?, admin_note=?, updated_at=datetime('now')
    WHERE  id=?
  `).run(status, admin_note || '', req.params.id);

  // If approved → mark pet as unavailable
  if (status === 'approved') {
    const r = db.prepare('SELECT pet_id FROM adoption_requests WHERE id=?').get(req.params.id);
    if (r) {
      db.prepare("UPDATE pets SET available=0, updated_at=datetime('now') WHERE id=?").run(r.pet_id);
    }
  }
  res.json({ message: `Request ${status}` });
});

// ============================================================
//  FAVORITES ROUTES
// ============================================================

// POST /api/favorites/:petId
app.post('/api/favorites/:petId', auth, (req, res) => {
  try {
    db.prepare('INSERT INTO favorites (user_id,pet_id) VALUES (?,?)').run(req.user.id, req.params.petId);
    res.json({ message: 'Added to favorites' });
  } catch {
    res.json({ message: 'Already in favorites' });
  }
});

// DELETE /api/favorites/:petId
app.delete('/api/favorites/:petId', auth, (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id=? AND pet_id=?').run(req.user.id, req.params.petId);
  res.json({ message: 'Removed from favorites' });
});

// GET /api/favorites
app.get('/api/favorites', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT p.* FROM favorites f JOIN pets p ON f.pet_id=p.id WHERE f.user_id=?
  `).all(req.user.id);
  res.json(rows);
});

// ============================================================
//  ADMIN ROUTES
// ============================================================

// GET /api/admin/stats
app.get('/api/admin/stats', auth, adminOnly, (req, res) => {
  res.json({
    totalPets:     db.prepare('SELECT COUNT(*) as c FROM pets').get().c,
    availablePets: db.prepare("SELECT COUNT(*) as c FROM pets WHERE available=1").get().c,
    totalUsers:    db.prepare("SELECT COUNT(*) as c FROM users WHERE role='user'").get().c,
    totalRequests: db.prepare('SELECT COUNT(*) as c FROM adoption_requests').get().c,
    pending:       db.prepare("SELECT COUNT(*) as c FROM adoption_requests WHERE status='pending'").get().c,
    approved:      db.prepare("SELECT COUNT(*) as c FROM adoption_requests WHERE status='approved'").get().c,
    rejected:      db.prepare("SELECT COUNT(*) as c FROM adoption_requests WHERE status='rejected'").get().c,
    dogCount:      db.prepare("SELECT COUNT(*) as c FROM pets WHERE type='dog'").get().c,
    catCount:      db.prepare("SELECT COUNT(*) as c FROM pets WHERE type='cat'").get().c,
  });
});

// GET /api/admin/users
app.get('/api/admin/users', auth, adminOnly, (req, res) => {
  const users = db.prepare(
    "SELECT id,name,email,phone,city,role,created_at FROM users ORDER BY created_at DESC"
  ).all();
  res.json(users);
});

// ============================================================
//  SERVE FRONTEND (catch-all)
// ============================================================
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/public/index.html'));
});

// ============================================================
//  START SERVER
// ============================================================
app.listen(PORT, () => {
  console.log('\n🐾 ========================================');
  console.log('   PawMatch — AI Pet Adoption System');
  console.log('   MCA Final Year Project');
  console.log('========================================');
  console.log(`\n✅ Server running at: http://localhost:${PORT}`);
  console.log('\n👤 Admin Login:');
  console.log('   Email   : admin@pawmatch.com');
  console.log('   Password: Admin@123');
  console.log('\n   Open browser → http://localhost:' + PORT);
  console.log('   Press Ctrl+C to stop\n');
});
