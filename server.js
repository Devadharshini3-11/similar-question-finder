const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const ml = require('./ml');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'similar-question-finder-super-secret-key-1093';

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database setup
const dbPath = path.join(__dirname, 'database.db');
const db = new DatabaseSync(dbPath);

// Create Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    category TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

// Seed Database if empty
const countStmt = db.prepare("SELECT COUNT(*) as count FROM questions");
const checkCount = countStmt.get();

if (checkCount.count === 0) {
    console.log("Database is empty. Seeding initial study questions for ML training...");
    
    // Create system user to own the seed questions
    const systemPassHash = bcrypt.hashSync('system-admin-pass-12345', 10);
    const userSelect = db.prepare("SELECT id FROM users WHERE username = ?");
    let systemUser = userSelect.get('system');
    let systemUserId;
    
    if (!systemUser) {
        const insertUser = db.prepare("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)");
        const userResult = insertUser.run('system', 'system@example.com', systemPassHash);
        systemUserId = userResult.lastInsertRowid;
    } else {
        systemUserId = systemUser.id;
    }

    // Seed questions from Mathematics, Computer Science, Physics, Chemistry
    const seedQuestions = [
        { text: "How do you solve a quadratic equation using the quadratic formula?", cat: "Mathematics" },
        { text: "What is the Pythagorean theorem and how is it used to find the hypotenuse of a right-angled triangle?", cat: "Mathematics" },
        { text: "Can you explain the difference between a derivative and an integral in calculus?", cat: "Mathematics" },
        { text: "How do you compute the eigenvalues and eigenvectors of a 2x2 matrix?", cat: "Mathematics" },
        { text: "What is the difference between bubble sort and quicksort in terms of time complexity?", cat: "Computer Science" },
        { text: "How does a binary search tree work and what is its average lookup time?", cat: "Computer Science" },
        { text: "What is the purpose of a primary key in a relational database management system?", cat: "Computer Science" },
        { text: "Explain the difference between synchronous and asynchronous execution in Javascript.", cat: "Computer Science" },
        { text: "What are Newton's three laws of motion and can you give examples of each?", cat: "Physics" },
        { text: "How does Einstein's theory of relativity explain gravity as the curvature of spacetime?", cat: "Physics" },
        { text: "What is the difference between nuclear fission and nuclear fusion?", cat: "Physics" },
        { text: "Explain the concept of quantum entanglement and how it relates to particle physics.", cat: "Physics" },
        { text: "What is the difference between an ionic bond and a covalent bond?", cat: "Chemistry" },
        { text: "How do you balance a chemical equation for a combustion reaction?", cat: "Chemistry" },
        { text: "What is the definition of pH and how does it measure acidity?", cat: "Chemistry" },
        { text: "Explain the periodic table trends for electronegativity and atomic radius.", cat: "Chemistry" }
    ];

    const insertQ = db.prepare("INSERT INTO questions (user_id, text, category) VALUES (?, ?, ?)");
    seedQuestions.forEach(q => {
        insertQ.run(systemUserId, q.text, q.cat);
    });
    console.log("Seeding complete!");
}

// Function to load questions and train the classifier
function retrainClassifier() {
    try {
        const stmt = db.prepare("SELECT text, category FROM questions");
        const allQuestions = stmt.all();
        ml.trainClassifier(allQuestions);
        console.log(`AI/ML Classifier successfully trained/updated with ${allQuestions.length} questions.`);
    } catch (err) {
        console.error("Error retraining classifier:", err);
    }
}

// Train classifier on startup
retrainClassifier();

// JWT Authentication Middleware
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
    
    if (!token) {
        return res.status(401).json({ error: 'Access token required. Please sign in.' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid or expired token. Please sign in again.' });
        }
        req.user = decoded;
        next();
    });
}

// ----------------------------------------------------
// AUTH ENDPOINTS
// ----------------------------------------------------

// Sign Up
app.post('/api/auth/signup', (req, res) => {
    const { username, email, password } = req.body;
    
    if (!username || !email || !password) {
        return res.status(400).json({ error: 'Username, email, and password are required.' });
    }

    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    try {
        const hash = bcrypt.hashSync(password, 10);
        const insertUser = db.prepare("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)");
        const result = insertUser.run(username.trim(), email.trim().toLowerCase(), hash);
        
        res.status(201).json({ message: 'User registered successfully. You can now login.' });
    } catch (err) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(409).json({ error: 'Username or Email already exists.' });
        }
        console.error("Signup error:", err);
        res.status(500).json({ error: 'Internal server error.' });
    }
});

// Login
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }

    try {
        const selectUser = db.prepare("SELECT * FROM users WHERE email = ?");
        const user = selectUser.get(email.trim().toLowerCase());
        
        if (!user || !bcrypt.compareSync(password, user.password_hash)) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        // Generate JWT token
        const token = jwt.sign(
            { id: user.id, username: user.username, email: user.email },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email
            }
        });
    } catch (err) {
        console.error("Login error:", err);
        res.status(500).json({ error: 'Internal server error.' });
    }
});

// Verify Session
app.get('/api/auth/me', authenticateToken, (req, res) => {
    res.json({ user: req.user });
});

// ----------------------------------------------------
// QUESTIONS API
// ----------------------------------------------------

// Get all questions
app.get('/api/questions', authenticateToken, (req, res) => {
    try {
        // Fetch questions along with the creator's username
        const stmt = db.prepare(`
            SELECT q.*, u.username as creator
            FROM questions q
            JOIN users u ON q.user_id = u.id
            ORDER BY q.created_at DESC
        `);
        const questions = stmt.all();
        res.json(questions);
    } catch (err) {
        console.error("Error fetching questions:", err);
        res.status(500).json({ error: 'Failed to fetch questions.' });
    }
});

// Add new question (triggers classification and saves to DB)
app.post('/api/questions', authenticateToken, (req, res) => {
    const { text, category } = req.body;
    
    if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Question text is required.' });
    }

    if (!category || !category.trim()) {
        return res.status(400).json({ error: 'Category/Tag is required.' });
    }

    try {
        const insertStmt = db.prepare(`
            INSERT INTO questions (user_id, text, category)
            VALUES (?, ?, ?)
        `);
        const result = insertStmt.run(req.user.id, text.trim(), category.trim());
        
        // Retrieve inserted question with creator username
        const getStmt = db.prepare(`
            SELECT q.*, u.username as creator
            FROM questions q
            JOIN users u ON q.user_id = u.id
            WHERE q.id = ?
        `);
        const newQuestion = getStmt.get(result.lastInsertRowid);
        
        // Retrain model on another thread/async cycle
        setImmediate(() => {
            retrainClassifier();
        });

        res.status(201).json(newQuestion);
    } catch (err) {
        console.error("Error saving question:", err);
        res.status(500).json({ error: 'Failed to save question.' });
    }
});

// Dynamic Auto-Tagging Prediction Endpoint
app.post('/api/questions/predict', authenticateToken, (req, res) => {
    const { text } = req.body;
    
    if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for prediction.' });
    }

    const prediction = ml.predictCategory(text.trim());
    res.json(prediction);
});

// Find Semantically Similar Questions
app.get('/api/questions/similar', authenticateToken, (req, res) => {
    const { text, excludeId } = req.query;
    
    if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Query text is required.' });
    }

    try {
        const stmt = db.prepare(`
            SELECT q.*, u.username as creator
            FROM questions q
            JOIN users u ON q.user_id = u.id
        `);
        const allQuestions = stmt.all();
        
        const limit = 5;
        const targetExcludeId = excludeId ? parseInt(excludeId) : null;
        
        const similar = ml.findSimilarQuestions(text.trim(), allQuestions, limit, targetExcludeId);
        
        res.json(similar);
    } catch (err) {
        console.error("Error searching similar questions:", err);
        res.status(500).json({ error: 'Failed to search similar questions.' });
    }
});

// Get unique tags and statistics
app.get('/api/stats', authenticateToken, (req, res) => {
    try {
        const totalQuestions = db.prepare("SELECT COUNT(*) as count FROM questions").get().count;
        const totalUsers = db.prepare("SELECT COUNT(*) as count FROM users").get().count;
        
        // Get question counts per category
        const categoryCounts = db.prepare(`
            SELECT category, COUNT(*) as count 
            FROM questions 
            GROUP BY category 
            ORDER BY count DESC
        `).all();
        
        res.json({
            totalQuestions,
            totalUsers,
            categoryCounts
        });
    } catch (err) {
        console.error("Error fetching stats:", err);
        res.status(500).json({ error: 'Failed to fetch statistics.' });
    }
});
app.get('/api/admin/users', authenticateToken, (req, res) => {
    const users = db.prepare(
        "SELECT id, username, email, created_at FROM users"
    ).all();

    res.json(users);
});

// ----------------------------------------------------
// FRONTEND ROUTING
// ----------------------------------------------------

// Handle SPA router fallback
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server
app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`Server running in Windows environment on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your web browser`);
    console.log(`====================================================`);
});
