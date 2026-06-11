// ============================================================
//  server.js — Express API Server
//  PawMatch AI Pet Adoption — MCA Final Year Project
//  Uses @libsql/client (works on ALL Node.js versions)
// ============================================================
const express  = require('express');
const cors     = require('cors');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const path     = require('path');
const { dbHelper, setup } = require('./db');

const app        = express();
const PORT       = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'pawmatch_secret_mca_2024';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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
// ============================================================
function computeScore(pet, prefs) {
  let score = 0;

  // 1. Pet type (35 pts)
  if (prefs.type === 'any' || prefs.type === pet.type) score += 35; else score += 5;

  // 2. Location (20 pts)
  const uLoc = (prefs.city || '').toLowerCase().trim();
  const pLoc = (pet.location || '').toLowerCase().trim();
  if (uLoc && (pLoc.includes(uLoc) || uLoc.includes(pLoc.split(' ')[0]))) score += 20; else score += 8;

  // 3. Activity level (20 pts)
  const acts = ['low', 'medium', 'high'];
  const aDiff = Math.abs(acts.indexOf(pet.activity_level) - acts.indexOf(prefs.activity_level));
  if (aDiff === 0) score += 20; else if (aDiff === 1) score += 10; else score += 3;

  // 4. Space (15 pts)
  const spaces = ['small', 'medium', 'large'];
  const sDiff = Math.abs(spaces.indexOf(pet.space_needed) - spaces.indexOf(prefs.living_space));
  if (sDiff === 0) score += 15; else if (sDiff === 1) score += 7; else score += 2;

  // 5. Vaccinated (5 pts)
  if (pet.vaccinated) score += 5;

  // 6. Available (2 pts)
  if (pet.available) score += 2;

  return Math.min(Math.round(score), 99);
}

// ============================================================
//  AUTH ROUTES
// ============================================================

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, phone, city, living_space, activity_level } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ error: 'Name, email and password are required' });
    if (password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const exists = await dbHelper.get('SELECT id FROM users WHERE email = ?', [email]);
    if (exists) return res.status(400).json({ error: 'Email is already registered' });

    const hash   = bcrypt.hashSync(password, 10);
    const result = await dbHelper.run(
      `INSERT INTO users (name,email,password,phone,city,living_space,activity_level) VALUES (?,?,?,?,?,?,?)`,
      [name, email, hash, phone || null, city || null, living_space || 'medium', activity_level || 'medium']
    );

    const user  = await dbHelper.get('SELECT id,name,email,role,city,living_space,activity_level FROM users WHERE id=?', [result.lastInsertRowid]);
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await dbHelper.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !bcrypt.compareSync(password, user.password))
      return res.status(401).json({ error: 'Invalid email or password' });

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    const { password: _, ...safe } = user;
    res.json({ token, user: safe });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me
app.get('/api/auth/me', auth, async (req, res) => {
  try {
    const user = await dbHelper.get(
      'SELECT id,name,email,role,phone,city,living_space,activity_level,created_at FROM users WHERE id=?',
      [req.user.id]
    );
    res.json(user);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/auth/me
app.put('/api/auth/me', auth, async (req, res) => {
  try {
    const { name, phone, city, living_space, activity_level } = req.body;
    await dbHelper.run(
      `UPDATE users SET name=?,phone=?,city=?,living_space=?,activity_level=? WHERE id=?`,
      [name, phone || null, city || null, living_space, activity_level, req.user.id]
    );
    const updated = await dbHelper.get(
      'SELECT id,name,email,role,city,living_space,activity_level FROM users WHERE id=?',
      [req.user.id]
    );
    res.json({ message: 'Profile updated', user: updated });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ============================================================
//  PET ROUTES
// ============================================================

// GET /api/pets
app.get('/api/pets', async (req, res) => {
  try {
    const { type, available, search } = req.query;
    let sql  = 'SELECT * FROM pets WHERE 1=1';
    const args = [];

    if (type && type !== 'any') { sql += ' AND type = ?'; args.push(type); }
    if (available !== undefined) { sql += ' AND available = ?'; args.push(available === 'true' ? 1 : 0); }
    if (search) {
      sql += ' AND (name LIKE ? OR breed LIKE ? OR location LIKE ?)';
      args.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    sql += ' ORDER BY created_at DESC';
    const pets = await dbHelper.all(sql, args);
    res.json(pets);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/pets/recommend/me
app.get('/api/pets/recommend/me', auth, async (req, res) => {
  try {
    const user = await dbHelper.get('SELECT * FROM users WHERE id=?', [req.user.id]);
    const pets = await dbHelper.all('SELECT * FROM pets WHERE available = 1');
    const scored = pets.map(p => ({ ...p, score: computeScore(p, user) })).sort((a, b) => b.score - a.score);
    res.json(scored);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/pets/recommend/custom
app.post('/api/pets/recommend/custom', auth, async (req, res) => {
  try {
    const pets   = await dbHelper.all('SELECT * FROM pets WHERE available = 1');
    const scored = pets.map(p => ({ ...p, score: computeScore(p, req.body) })).sort((a, b) => b.score - a.score);
    res.json(scored);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/pets/:id
app.get('/api/pets/:id', async (req, res) => {
  try {
    const pet = await dbHelper.get('SELECT * FROM pets WHERE id = ?', [req.params.id]);
    if (!pet) return res.status(404).json({ error: 'Pet not found' });
    res.json(pet);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/pets (admin)
app.post('/api/pets', auth, adminOnly, async (req, res) => {
  try {
    const { pet_code, name, type, breed, age, color, weight, health, vaccinated, neutered,
            available, location, activity_level, space_needed, description, traits, emoji, bg_color } = req.body;
    if (!name || !type || !breed || !age)
      return res.status(400).json({ error: 'name, type, breed and age are required' });

    const result = await dbHelper.run(
      `INSERT INTO pets (pet_code,name,type,breed,age,color,weight,health,vaccinated,neutered,
        available,location,activity_level,space_needed,description,traits,emoji,bg_color)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [pet_code || 'P'+Date.now(), name, type, breed, parseFloat(age),
       color||'', weight||'', health||'Good',
       vaccinated?1:0, neutered?1:0, available!==false?1:0,
       location||'Hyderabad', activity_level||'medium', space_needed||'medium',
       description||'', traits||'', emoji||'🐾', bg_color||'#fff8e8']
    );
    res.json({ id: result.lastInsertRowid, message: 'Pet added successfully' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/pets/:id (admin)
app.put('/api/pets/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, type, breed, age, color, weight, health, vaccinated, neutered,
            available, location, activity_level, space_needed, description, traits, emoji } = req.body;
    await dbHelper.run(
      `UPDATE pets SET name=?,type=?,breed=?,age=?,color=?,weight=?,health=?,
        vaccinated=?,neutered=?,available=?,location=?,activity_level=?,
        space_needed=?,description=?,traits=?,emoji=?,updated_at=datetime('now') WHERE id=?`,
      [name, type, breed, parseFloat(age), color, weight, health,
       vaccinated?1:0, neutered?1:0, available?1:0,
       location, activity_level, space_needed, description, traits, emoji, req.params.id]
    );
    res.json({ message: 'Pet updated successfully' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/pets/:id (admin)
app.delete('/api/pets/:id', auth, adminOnly, async (req, res) => {
  try {
    await dbHelper.run('DELETE FROM pets WHERE id=?', [req.params.id]);
    res.json({ message: 'Pet deleted successfully' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ============================================================
//  ADOPTION REQUEST ROUTES
// ============================================================

// POST /api/requests
app.post('/api/requests', auth, async (req, res) => {
  try {
    const { pet_id, message, match_score } = req.body;
    const pet = await dbHelper.get('SELECT * FROM pets WHERE id=?', [pet_id]);
    if (!pet) return res.status(404).json({ error: 'Pet not found' });

    const existing = await dbHelper.get(
      'SELECT id FROM adoption_requests WHERE user_id=? AND pet_id=?',
      [req.user.id, pet_id]
    );
    if (existing) return res.status(400).json({ error: 'You already requested to adopt this pet' });

    const result = await dbHelper.run(
      `INSERT INTO adoption_requests (user_id,pet_id,message,match_score) VALUES (?,?,?,?)`,
      [req.user.id, pet_id, message||'', match_score||0]
    );
    res.json({ id: result.lastInsertRowid, message: 'Adoption request submitted!' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/requests/mine
app.get('/api/requests/mine', auth, async (req, res) => {
  try {
    const rows = await dbHelper.all(
      `SELECT r.*, p.name as pet_name, p.breed, p.emoji, p.bg_color, p.location as pet_location
       FROM adoption_requests r JOIN pets p ON r.pet_id = p.id
       WHERE r.user_id = ? ORDER BY r.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/requests (admin)
app.get('/api/requests', auth, adminOnly, async (req, res) => {
  try {
    const rows = await dbHelper.all(
      `SELECT r.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
              p.name as pet_name, p.breed, p.emoji, p.location as pet_location
       FROM adoption_requests r
       JOIN users u ON r.user_id = u.id
       JOIN pets  p ON r.pet_id  = p.id
       ORDER BY r.created_at DESC`
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/requests/:id (admin)
app.put('/api/requests/:id', auth, adminOnly, async (req, res) => {
  try {
    const { status, admin_note } = req.body;
    await dbHelper.run(
      `UPDATE adoption_requests SET status=?,admin_note=?,updated_at=datetime('now') WHERE id=?`,
      [status, admin_note||'', req.params.id]
    );
    if (status === 'approved') {
      const r = await dbHelper.get('SELECT pet_id FROM adoption_requests WHERE id=?', [req.params.id]);
      if (r) await dbHelper.run("UPDATE pets SET available=0,updated_at=datetime('now') WHERE id=?", [r.pet_id]);
    }
    res.json({ message: `Request ${status}` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ============================================================
//  FAVORITES ROUTES
// ============================================================

app.post('/api/favorites/:petId', auth, async (req, res) => {
  try {
    await dbHelper.run('INSERT INTO favorites (user_id,pet_id) VALUES (?,?)', [req.user.id, req.params.petId]);
    res.json({ message: 'Added to favorites' });
  } catch { res.json({ message: 'Already in favorites' }); }
});

app.delete('/api/favorites/:petId', auth, async (req, res) => {
  try {
    await dbHelper.run('DELETE FROM favorites WHERE user_id=? AND pet_id=?', [req.user.id, req.params.petId]);
    res.json({ message: 'Removed from favorites' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/favorites', auth, async (req, res) => {
  try {
    const rows = await dbHelper.all(
      `SELECT p.* FROM favorites f JOIN pets p ON f.pet_id=p.id WHERE f.user_id=?`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ============================================================
//  ADMIN ROUTES
// ============================================================

app.get('/api/admin/stats', auth, adminOnly, async (req, res) => {
  try {
    const [totalPets, availablePets, totalUsers, totalRequests, pending, approved, rejected, dogCount, catCount] = await Promise.all([
      dbHelper.get('SELECT COUNT(*) as c FROM pets'),
      dbHelper.get('SELECT COUNT(*) as c FROM pets WHERE available=1'),
      dbHelper.get("SELECT COUNT(*) as c FROM users WHERE role='user'"),
      dbHelper.get('SELECT COUNT(*) as c FROM adoption_requests'),
      dbHelper.get("SELECT COUNT(*) as c FROM adoption_requests WHERE status='pending'"),
      dbHelper.get("SELECT COUNT(*) as c FROM adoption_requests WHERE status='approved'"),
      dbHelper.get("SELECT COUNT(*) as c FROM adoption_requests WHERE status='rejected'"),
      dbHelper.get("SELECT COUNT(*) as c FROM pets WHERE type='dog'"),
      dbHelper.get("SELECT COUNT(*) as c FROM pets WHERE type='cat'"),
    ]);
    res.json({
      totalPets: totalPets.c, availablePets: availablePets.c,
      totalUsers: totalUsers.c, totalRequests: totalRequests.c,
      pending: pending.c, approved: approved.c, rejected: rejected.c,
      dogCount: dogCount.c, catCount: catCount.c
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/admin/users', auth, adminOnly, async (req, res) => {
  try {
    const users = await dbHelper.all(
      "SELECT id,name,email,phone,city,role,created_at FROM users ORDER BY created_at DESC"
    );
    res.json(users);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ============================================================
//  SERVE FRONTEND
// ============================================================
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ============================================================
//  START SERVER — wait for DB setup first
// ============================================================
setup().then(() => {
  app.listen(PORT, () => {
    console.log('\n🐾 ========================================');
    console.log('   PawMatch — AI Pet Adoption System');
    console.log('   MCA Final Year Project');
    console.log('==========================================');
    console.log(`\n✅ Server running at: http://localhost:${PORT}`);
    console.log('\n👤 Admin: admin@pawmatch.com / Admin@123\n');
  });
}).catch(err => {
  console.error('❌ Database setup failed:', err);
  process.exit(1);
});