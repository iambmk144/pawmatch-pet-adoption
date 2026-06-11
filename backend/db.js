// ============================================================
//  db.js — Database setup + seeding
//  PawMatch AI Pet Adoption — MCA Final Year Project
// ============================================================
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path   = require('path');

const db = new DatabaseSync(path.join(__dirname, 'pawmatch.db'));

// ── Create tables ──────────────────────────────────────────
db.exec(`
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
  );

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
  );

  CREATE TABLE IF NOT EXISTS adoption_requests (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    pet_id      INTEGER NOT NULL,
    status      TEXT    DEFAULT 'pending',
    message     TEXT,
    match_score INTEGER DEFAULT 0,
    admin_note  TEXT,
    created_at  TEXT    DEFAULT (datetime('now')),
    updated_at  TEXT    DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (pet_id)  REFERENCES pets(id)
  );

  CREATE TABLE IF NOT EXISTS favorites (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    pet_id     INTEGER NOT NULL,
    created_at TEXT    DEFAULT (datetime('now')),
    UNIQUE(user_id, pet_id)
  );
`);

// ── Seed admin user ────────────────────────────────────────
const adminExists = db.prepare("SELECT id FROM users WHERE email = 'admin@pawmatch.com'").get();
if (!adminExists) {
  const hash = bcrypt.hashSync('Admin@123', 10);
  db.prepare(`INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)`)
    .run('Admin', 'admin@pawmatch.com', hash, 'admin');
  console.log('✅ Admin seeded: admin@pawmatch.com / Admin@123');
}

// ── Seed 10 pets ───────────────────────────────────────────
const petCount = db.prepare('SELECT COUNT(*) as c FROM pets').get();
if (petCount.c === 0) {
  const ins = db.prepare(`
    INSERT INTO pets
      (pet_code,name,type,breed,age,color,weight,health,vaccinated,neutered,
       available,location,activity_level,space_needed,description,traits,emoji,bg_color)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  const pets = [
    ['P001','Buddy','dog','Golden Retriever',2,'Golden','28 kg','Excellent',1,1,1,
     'Hyderabad','high','large',
     'Buddy is an energetic golden retriever who loves outdoor adventures and fetch sessions. He was found near Jubilee Hills and has lived with a foster family for 4 months. Great with kids and other dogs.',
     'Friendly,Playful,Trainable,Kid-friendly','🐕','#fff8e8'],

    ['P002','Luna','cat','Persian Cat',3,'White','4 kg','Good',1,1,1,
     'Secunderabad','low','small',
     'Luna is a serene Persian who loves lazy afternoons and gentle cuddles on the couch. She is perfectly suited for apartment life and prefers a quiet, stable environment.',
     'Calm,Independent,Affectionate,Quiet','🐱','#f0f0ff'],

    ['P003','Max','dog','Labrador Mix',1,'Black','22 kg','Excellent',0,0,1,
     'Kukatpally','high','medium',
     'Max is a young lab mix overflowing with energy and affection — perfect for active families. He loves morning jogs and splashing in water. Due for second vaccinations next month.',
     'Energetic,Loyal,Curious,Social','🐶','#e8f5e8'],

    ['P004','Mochi','cat','Domestic Shorthair',4,'Tabby','3.5 kg','Good',1,1,1,
     'Banjara Hills','low','small',
     'Mochi is a tabby cat who enjoys window-watching and interactive toy sessions. He has been neutered and is fully litter-trained, making him an easy and delightful companion.',
     'Playful,Gentle,Curious,Independent','🐈','#fff3e8'],

    ['P005','Rocky','dog','German Shepherd',5,'Brown & Black','34 kg','Good',1,0,1,
     'Madhapur','medium','large',
     'Rocky is a well-trained shepherd looking for a caring home with space to patrol and protect. He responds to basic commands and has lived with children before.',
     'Protective,Intelligent,Loyal,Alert','🦮','#f5e8ff'],

    ['P006','Lily','cat','Siamese Mix',2,'Cream & Brown','3.2 kg','Excellent',1,1,0,
     'Gachibowli','medium','small',
     'Lily loves chatting with her humans and is happiest when she is the center of attention. She has a pending adoption in process — join the waitlist in case it falls through.',
     'Vocal,Social,Playful,Affectionate','🐈‍⬛','#e8fff5'],

    ['P007','Bruno','dog','Beagle',3,'Tri-color','12 kg','Good',1,1,1,
     'Dilsukhnagar','medium','medium',
     'Bruno is a scent-driven beagle who loves neighborhood walks and making new friends. He has lived in an apartment before and adapts well to family routines.',
     'Friendly,Curious,Gentle,Pack-oriented','🐩','#fff8f0'],

    ['P008','Nala','cat','Russian Blue Mix',1,'Blue-Grey','2.8 kg','Excellent',0,0,1,
     'Ameerpet','low','small',
     'Nala is a shy but deeply loving cat who bonds strongly with her chosen human. She needs a calm household and patience in the first two weeks — after that she becomes endlessly devoted.',
     'Reserved,Gentle,Intelligent,Loyal','🐱','#e8eeff'],

    ['P009','Charlie','dog','Cocker Spaniel',4,'Golden Brown','14 kg','Good',1,1,1,
     'KPHB Colony','low','medium',
     'Charlie is a gentle and affectionate cocker spaniel who loves cuddles and short walks. He is great with elderly owners and calm households.',
     'Gentle,Affectionate,Calm,Loyal','🐕‍🦺','#fef3e8'],

    ['P010','Cleo','cat','Bengal Mix',2,'Spotted Brown','4.2 kg','Excellent',1,0,1,
     'Ameerpet','high','medium',
     'Cleo is an adventurous Bengal mix who loves to explore high shelves and play fetch. She needs stimulation and an active owner who can keep up with her energy.',
     'Adventurous,Intelligent,Playful,Wild','🐆','#e8f8ff'],
  ];

  pets.forEach(p => ins.run(...p));
  console.log('✅ 10 pets seeded');
}

module.exports = db;
