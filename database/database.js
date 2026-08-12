const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const dbPath = path.join(__dirname, "cloudstorage.db");

const db = new sqlite3.Database(dbPath, (err) => {

    if (err) {
        console.error(
            "Database connection failed:",
            err.message
        );
    } else {
        console.log(
            "Connected to SQLite database."
        );
    }

});

// =========================
// USERS TABLE
// =========================

db.run(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`, (err) => {

    if (err) {
        console.error(
            "Error creating users table:",
            err.message
        );
    } else {
        console.log(
            "Users table ready."
        );
    }

});

// =========================
// SHARES TABLE
// =========================

db.run(`
    CREATE TABLE IF NOT EXISTS shares (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        filename TEXT NOT NULL,

        share_token TEXT UNIQUE NOT NULL,

        expiry DATETIME,

        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`, (err) => {

    if (err) {
        console.error(
            "Error creating shares table:",
            err.message
        );
    } else {
        console.log(
            "Shares table ready."
        );
    }

});

module.exports = db;