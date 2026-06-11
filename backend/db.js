// ============================================================
//  db.js — Database setup using @libsql/client (works on all Node versions)
//  PawMatch AI Pet Adoption — MCA Final Year Project
// ============================================================
const { createClient } = require('@libsql/client');
const bcrypt = require('bcryptjs');
const path   = require('path');

// Create local SQLite file database
const db = createClient({
  url: 'file:' + path.join(__dirname, 'pawmatch.db')
});

// ── Helper: run multiple setup queries ────────────────────
async function setup() {
  // Create tables
  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      name           TEXT    NOT NULL,
      email          TEXT    UNIQUE NOT NULL,
      password       TEXT    NOT NULL,
      phone          TEXT,
      city           TEXT,
      living_space   TEXT    DEFAULT 'medium',
      activity_level TEXT    DEFAULT 'medium',
      role           TEXT    DEFAULT 'user',
      created_at     TEXT    DEFAULT (datetime('now'))
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS pets (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_code       TEXT    UNIQUE,
      name           TEXT    NOT NULL,
      type           TEXT    NOT NULL,
      breed          TEXT    NOT NULL,
      age            REAL    NOT NULL,
      color          TEXT,
      weight         TEXT,
      health         TEXT    DEFAULT 'Good',
      vaccinated     INTEGER DEFAULT 0,
      neutered       INTEGER DEFAULT 0,
      available      INTEGER DEFAULT 1,
      location       TEXT,
      activity_level TEXT    DEFAULT 'medium',
      space_needed   TEXT    DEFAULT 'medium',
      description    TEXT,
      traits         TEXT,
      emoji          TEXT    DEFAULT '🐾',
      bg_color       TEXT    DEFAULT '#fff8e8',
      created_at     TEXT    DEFAULT (datetime('now')),
      updated_at     TEXT    DEFAULT (datetime('now'))
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS adoption_requests (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL,
      pet_id      INTEGER NOT NULL,
      status      TEXT    DEFAULT 'pending',
      message     TEXT,
      match_score INTEGER DEFAULT 0,
      admin_note  TEXT,
      created_at  TEXT    DEFAULT (datetime('now')),
      updated_at  TEXT    DEFAULT (datetime('now'))
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS favorites (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      pet_id     INTEGER NOT NULL,
      created_at TEXT    DEFAULT (datetime('now')),
      UNIQUE(user_id, pet_id)
    )
  `);

  // Seed admin user
  const adminCheck = await db.execute("SELECT id FROM users WHERE email = 'admin@pawmatch.com'");
  if (adminCheck.rows.length === 0) {
    const hash = bcrypt.hashSync('Admin@123', 10);
    await db.execute({
      sql: `INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)`,
      args: ['Admin', 'admin@pawmatch.com', hash, 'admin']
    });
    console.log('✅ Admin seeded: admin@pawmatch.com / Admin@123');
  }

  // Seed 10 pets
  const petCheck = await db.execute('SELECT COUNT(*) as c FROM pets');
  if (petCheck.rows[0].c === 0) {
    const pets = [
      ['P001','Buddy','dog','Golden Retriever',2,'Golden','28 kg','Excellent',1,1,1,'Hyderabad','high','large',
       'Buddy is an energetic golden retriever who loves outdoor adventures and fetch sessions. He was found near Jubilee Hills and has lived with a foster family for 4 months. Great with kids and other dogs.',
       'Friendly,Playful,Trainable,Kid-friendly','🐕','#fff8e8'],

      ['P002','Luna','cat','Persian Cat',3,'White','4 kg','Good',1,1,1,'Secunderabad','low','small',
       'Luna is a serene Persian who loves lazy afternoons and gentle cuddles on the couch. She is perfectly suited for apartment life and prefers a quiet, stable environment.',
       'Calm,Independent,Affectionate,Quiet','🐱','#f0f0ff'],

      ['P003','Max','dog','Labrador Mix',1,'Black','22 kg','Excellent',0,0,1,'Kukatpally','high','medium',
       'Max is a young lab mix overflowing with energy and affection — perfect for active families. He loves morning jogs and splashing in water.',
       'Energetic,Loyal,Curious,Social','🐶','#e8f5e8'],

      ['P004','Mochi','cat','Domestic Shorthair',4,'Tabby','3.5 kg','Good',1,1,1,'Banjara Hills','low','small',
       'Mochi is a tabby cat who enjoys window-watching and interactive toy sessions. He has been neutered and is fully litter-trained.',
       'Playful,Gentle,Curious,Independent','🐈','#fff3e8'],

      ['P005','Rocky','dog','German Shepherd',5,'Brown & Black','34 kg','Good',1,0,1,'Madhapur','medium','large',
       'Rocky is a well-trained shepherd looking for a caring home with space to patrol and protect. He responds to basic commands and has lived with children before.',
       'Protective,Intelligent,Loyal,Alert','🦮','#f5e8ff'],

      ['P006','Lily','cat','Siamese Mix',2,'Cream & Brown','3.2 kg','Excellent',1,1,0,'Gachibowli','medium','small',
       'Lily loves chatting with her humans and is happiest when she is the center of attention. Pending adoption — join the waitlist.',
       'Vocal,Social,Playful,Affectionate','🐈‍⬛','#e8fff5'],

      ['P007','Bruno','dog','Beagle',3,'Tri-color','12 kg','Good',1,1,1,'Dilsukhnagar','medium','medium',
       'Bruno is a scent-driven beagle who loves neighborhood walks and making new friends. Adapts well to family routines.',
       'Friendly,Curious,Gentle,Pack-oriented','🐩','#fff8f0'],

      ['P008','Nala','cat','Russian Blue Mix',1,'Blue-Grey','2.8 kg','Excellent',0,0,1,'Ameerpet','low','small',
       'Nala is a shy but deeply loving cat who bonds strongly with her chosen human. Needs a calm household.',
       'Reserved,Gentle,Intelligent,Loyal','🐱','#e8eeff'],

      ['P009','Charlie','dog','Cocker Spaniel',4,'Golden Brown','14 kg','Good',1,1,1,'KPHB Colony','low','medium',
       'Charlie is a gentle and affectionate cocker spaniel who loves cuddles and short walks. Great with elderly owners.',
       'Gentle,Affectionate,Calm,Loyal','🐕‍🦺','#fef3e8'],

      ['P010','Cleo','cat','Bengal Mix',2,'Spotted Brown','4.2 kg','Excellent',1,0,1,'Ameerpet','high','medium',
       'Cleo is an adventurous Bengal mix who loves to explore high shelves and play fetch. Needs an active owner.',
       'Adventurous,Intelligent,Playful,Wild','🐆','#e8f8ff'],
    ];

    for (const p of pets) {
      await db.execute({
        sql: `INSERT INTO pets (pet_code,name,type,breed,age,color,weight,health,vaccinated,neutered,
              available,location,activity_level,space_needed,description,traits,emoji,bg_color)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        args: p
      });
    }
    console.log('✅ 10 pets seeded');
  }

  console.log('✅ Database ready');
}

// ── Query helpers to mimic synchronous API ─────────────────
const dbHelper = {
  // Get single row
  async get(sql, args = []) {
    const result = await db.execute({ sql, args });
    return result.rows[0] || null;
  },

  // Get all rows
  async all(sql, args = []) {
    const result = await db.execute({ sql, args });
    return result.rows;
  },

  // Run insert/update/delete
  async run(sql, args = []) {
    const result = await db.execute({ sql, args });
    return { lastInsertRowid: result.lastInsertRowid, changes: result.rowsAffected };
  }
};

module.exports = { dbHelper, setup };