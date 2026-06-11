# 🐾 PawMatch — AI-Based Pet Adoption System

> MCA Final Year Project | Full Stack Web Application

## 🔗 Live Demo
https://pawmatch-pet-adoption.onrender.com/

## 📌 About
PawMatch is an AI-powered pet adoption platform that matches users 
with suitable pets based on lifestyle preferences using a weighted 
machine learning scoring algorithm.

## 🤖 AI Matching Algorithm
Calculates compatibility score (0-99) based on:
- Pet type preference → 35 pts
- Location proximity → 20 pts  
- Activity level match → 20 pts
- Living space match → 15 pts
- Vaccination status → 5 pts
- Availability → 2 pts

## 🛠️ Tech Stack
| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js + Express.js |
| Database | SQLite |
| Auth | JWT + bcryptjs |
| Deployment | Render.com |

## ✅ Features
- 🔐 User Registration & JWT Authentication
- 🤖 AI-powered pet recommendations with match scores
- 🐾 Browse all pets with search and filters
- 💌 Submit and track adoption requests
- ❤️ Save favorite pets
- 🛡️ Full admin panel (CRUD pets, approve/reject requests)
- 📊 Admin dashboard with live statistics

## 🖥️ Screenshots
<img width="1918" height="968" alt="Screenshot 2026-06-11 183107" src="https://github.com/user-attachments/assets/0ef23bfa-e647-4ac9-8f5e-1e43575414e7" />
<img width="1918" height="967" alt="Screenshot 2026-06-11 183120" src="https://github.com/user-attachments/assets/adc3cc3d-5cdd-4d1e-a2c7-d4734d31ba86" />
<img width="1902" height="963" alt="Screenshot 2026-06-11 183002" src="https://github.com/user-attachments/assets/d1dd771c-0a02-4b8b-a781-dd7222a2190f" />
<img width="1892" height="968" alt="Screenshot 2026-06-11 183322" src="https://github.com/user-attachments/assets/4ccd7615-9da1-4e72-99c1-3a11f0f51f46" />
<img width="1902" height="962" alt="Screenshot 2026-06-11 183310" src="https://github.com/user-attachments/assets/a79adf4f-310c-4a7c-92b8-db4118a0d781" />

<img width="1890" height="971" alt="Screenshot 2026-06-11 183253" src="https://github.com/user-attachments/assets/950fb118-9b8c-46d9-aae5-6d39f869015a" />

<img width="1896" height="968" alt="Screenshot 2026-06-11 183222" src="https://github.com/user-attachments/assets/2ad9dbea-3e80-4588-8210-e59e32848a04" />
<img width="1882" height="970" alt="Screenshot 2026-06-11 183200" src="https://github.com/user-attachments/assets/e4cfba47-c92a-4e65-a7de-4128004060cf" />








## 👤 Demo Credentials
| Role | Email | Password |
|------|-------|----------|
| Admin | admin@pawmatch.com | Admin@123 |
| User | Register from app | Your choice |

## 🚀 Run Locally
```bash
cd backend
npm install
node server.js
```
Open: http://localhost:3000

## 📂 Project Structure
pawmatch-pet-adoption/
├── backend/
│   ├── server.js      # Express API - all routes
│   ├── db.js          # SQLite database + seed data
│   ├── package.json
│   └── public/
│       └── index.html # Complete SPA frontend
└── README.md
## 👨‍💻 Developer
Murali Krishna Basavamgari   
iammuralikrishna144@gmail.com
