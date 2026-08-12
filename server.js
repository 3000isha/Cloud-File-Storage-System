require("dotenv").config();

const express = require("express");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const multer = require("multer");

const {
    S3Client,
    PutObjectCommand,
    ListObjectsV2Command,
    GetObjectCommand,
    DeleteObjectCommand
} = require("@aws-sdk/client-s3");

const {
    getSignedUrl
} = require("@aws-sdk/s3-request-presigner");

const db = require("./database/database");

// =========================
// App Configuration
// =========================

const app = express();
const PORT = process.env.PORT || 3000;

// =========================
// AWS S3 Configuration
// =========================

const s3 = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

const BUCKET_NAME = process.env.AWS_BUCKET_NAME;

// =========================
// Middleware
// =========================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CSS, JS and images
app.use(
    express.static(
        path.join(__dirname, "public")
    )
);

// =========================
// File Upload Configuration
// =========================

// Files are temporarily stored in memory
// before being uploaded to AWS S3.

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 50 * 1024 * 1024 // 50 MB
    }
});

// =========================
// Web Pages
// =========================

app.get("/", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "views",
            "index.html"
        )
    );

});

app.get("/login", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "views",
            "login.html"
        )
    );

});

app.get("/register", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "views",
            "register.html"
        )
    );

});

app.get("/dashboard", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "views",
            "dashboard.html"
        )
    );

});

// =========================
// REGISTER API
// =========================

app.post("/api/register", async (req, res) => {

    const {
        name,
        email,
        password
    } = req.body;

    if (!name || !email || !password) {

        return res.status(400).json({
            message:
                "Please fill all fields."
        });

    }

    if (password.length < 6) {

        return res.status(400).json({
            message:
                "Password must be at least 6 characters."
        });

    }

    try {

        const hashedPassword =
            await bcrypt.hash(
                password,
                10
            );

        const sql = `
            INSERT INTO users
            (name, email, password)
            VALUES (?, ?, ?)
        `;

        db.run(
            sql,
            [
                name,
                email,
                hashedPassword
            ],
            function (err) {

                if (err) {

                    console.error(
                        "Registration error:",
                        err.message
                    );

                    if (
                        err.message.includes(
                            "UNIQUE"
                        )
                    ) {

                        return res.status(409).json({
                            message:
                                "Email already registered."
                        });

                    }

                    return res.status(500).json({
                        message:
                            "Registration failed."
                    });

                }

                res.status(201).json({

                    message:
                        "Account created successfully!"

                });

            }
        );

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message:
                "Registration failed."
        });

    }

});

// =========================
// LOGIN API
// =========================

app.post("/api/login", (req, res) => {

    const {
        email,
        password
    } = req.body;

    if (!email || !password) {

        return res.status(400).json({
            message:
                "Please enter email and password."
        });

    }

    const sql = `
        SELECT *
        FROM users
        WHERE email = ?
    `;

    db.get(
        sql,
        [email],
        async (err, user) => {

            if (err) {

                console.error(
                    "Login error:",
                    err.message
                );

                return res.status(500).json({
                    message:
                        "Login failed."
                });

            }

            if (!user) {

                return res.status(401).json({
                    message:
                        "Invalid email or password."
                });

            }

            try {

                const passwordMatch =
                    await bcrypt.compare(
                        password,
                        user.password
                    );

                if (!passwordMatch) {

                    return res.status(401).json({
                        message:
                            "Invalid email or password."
                    });

                }

                res.json({

                    message:
                        "Login successful!",

                    user: {

                        id: user.id,

                        name: user.name,

                        email: user.email

                    }

                });

            } catch (error) {

                console.error(error);

                res.status(500).json({
                    message:
                        "Login failed."
                });

            }

        }
    );

});

// =========================
// UPLOAD FILE TO AWS S3
// =========================

app.post(
    "/api/upload",
    upload.single("file"),
    async (req, res) => {

        if (!req.file) {

            return res.status(400).json({
                message:
                    "Please select a file."
            });

        }

        try {

            // Create unique file name
            const uniqueName =
                Date.now() +
                "-" +
                req.file.originalname;

            // Store inside uploads/ folder
            // in the S3 bucket
            const s3Key =
                "uploads/" +
                uniqueName;

            const command =
                new PutObjectCommand({

                    Bucket:
                        BUCKET_NAME,

                    Key:
                        s3Key,

                    Body:
                        req.file.buffer,

                    ContentType:
                        req.file.mimetype

                });

            await s3.send(command);

            console.log(
                "☁️ Uploaded to S3:",
                s3Key
            );

            res.json({

                message:
                    "File uploaded successfully to AWS S3!",

                file: {

                    name:
                        req.file.originalname,

                    storedName:
                        s3Key,

                    size:
                        req.file.size

                }

            });

        } catch (error) {

            console.error(
                "S3 Upload Error:",
                error
            );

            res.status(500).json({

                message:
                    "Could not upload file to AWS S3."

            });

        }

    }
);

// =========================
// GET FILES FROM AWS S3
// =========================

app.get(
    "/api/files",
    async (req, res) => {

        try {

            const command =
                new ListObjectsV2Command({

                    Bucket:
                        BUCKET_NAME,

                    Prefix:
                        "uploads/"

                });

            const data =
                await s3.send(command);

            const files =
                data.Contents || [];

            const fileData =
                files.map(file => {

                    const filename =
                        file.Key.replace(
                            "uploads/",
                            ""
                        );

                    return {

                        name:
                            filename,

                        size:
                            file.Size || 0,

                        date:
                            file.LastModified
                                ? file.LastModified
                                    .toLocaleString()
                                : ""

                    };

                });

            res.json(fileData);

        } catch (error) {

            console.error(
                "S3 List Error:",
                error
            );

            res.status(500).json({

                message:
                    "Unable to load files from AWS S3."

            });

        }

    }
);

// =========================
// DOWNLOAD FILE FROM S3
// =========================

// =========================
// DOWNLOAD FILE FROM S3
// =========================

app.get(
    "/api/download/:filename",
    async (req, res) => {

        try {

            const filename =
                path.basename(
                    req.params.filename
                );

            const s3Key =
                "uploads/" + filename;

            const command =
                new GetObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: s3Key,
                    ResponseContentDisposition:
                        `attachment; filename="${filename}"`
                });

            const signedUrl =
                await getSignedUrl(
                    s3,
                    command,
                    {
                        expiresIn: 300
                    }
                );

            res.redirect(signedUrl);

        } catch (error) {

            console.error(
                "S3 Download Error:",
                error
            );

            res.status(404).send(
                "File not found."
            );
        }
    }
);
// =========================
// DELETE FILE FROM S3
// =========================

app.delete(
    "/api/files/:filename",
    async (req, res) => {

        try {

            const filename =
                path.basename(
                    req.params.filename
                );

            const s3Key =
                "uploads/" +
                filename;

            const command =
                new DeleteObjectCommand({

                    Bucket:
                        BUCKET_NAME,

                    Key:
                        s3Key

                });

            await s3.send(command);

            console.log(
                "🗑️ Deleted from S3:",
                s3Key
            );

            res.json({

                message:
                    "File deleted successfully from AWS S3."

            });

        } catch (error) {

            console.error(
                "S3 Delete Error:",
                error
            );

            res.status(500).json({

                message:
                    "Could not delete file from AWS S3."

            });

        }

    }
);

// =========================
// AWS TEST API
// =========================

// =========================
// CREATE SHARE LINK
// =========================

app.post(
    "/api/share/:filename",
    async (req, res) => {

        try {

            const filename =
                path.basename(
                    req.params.filename
                );

            // Check expiry option
            const expiryHours =
                parseInt(req.body.expiryHours) || 24;

            // Generate secure random token
            const shareToken =
                crypto.randomBytes(32).toString("hex");

            // Calculate expiry time
            const expiryDate =
                new Date(
                    Date.now() +
                    expiryHours * 60 * 60 * 1000
                );

            // First check that file exists in S3
            const checkCommand =
                new GetObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: "uploads/" + filename
                });

            try {

                await s3.send(checkCommand);

            } catch (error) {

                return res.status(404).json({
                    message:
                        "File not found in AWS S3."
                });

            }

            // Save share information
            const sql = `
                INSERT INTO shares
                (filename, share_token, expiry)
                VALUES (?, ?, ?)
            `;

            db.run(
                sql,
                [
                    filename,
                    shareToken,
                    expiryDate.toISOString()
                ],
                function (err) {

                    if (err) {

                        console.error(
                            "Share creation error:",
                            err.message
                        );

                        return res.status(500).json({
                            message:
                                "Could not create share link."
                        });

                    }

                    // Create share URL
                    const shareLink =
                        `${req.protocol}://${req.get("host")}/share/${shareToken}`;

                    res.json({

                        message:
                            "Share link created successfully!",

                        shareLink:
                            shareLink,

                        expiresAt:
                            expiryDate.toISOString()

                    });

                }
            );

        } catch (error) {

            console.error(
                "Share Error:",
                error
            );

            res.status(500).json({

                message:
                    "Could not create share link."

            });

        }

    }
);
// =========================
// OPEN SHARED FILE
// =========================

app.get(
    "/share/:token",
    async (req, res) => {

        try {

            const token = req.params.token;

            const sql = `
                SELECT *
                FROM shares
                WHERE share_token = ?
            `;

            db.get(
                sql,
                [token],
                async (err, share) => {

                    if (err) {

                        console.error(err);

                        return res.status(500).send(
                            "Server error."
                        );
                    }

                    if (!share) {

                        return res.status(404).send(
                            "Share link not found."
                        );
                    }

                    // Check whether link has expired
                    if (
                        share.expiry &&
                        new Date(share.expiry) < new Date()
                    ) {

                        return res.status(410).send(
                            "This share link has expired."
                        );
                    }

                    try {

                        const command =
                            new GetObjectCommand({
                                Bucket: BUCKET_NAME,

                                Key:
                                    "uploads/" +
                                    share.filename,

                                ResponseContentDisposition:
                                    `attachment; filename="${share.filename}"`
                            });

                        const signedUrl =
                            await getSignedUrl(
                                s3,
                                command,
                                {
                                    expiresIn: 300
                                }
                            );

                        res.redirect(signedUrl);

                    } catch (error) {

                        console.error(
                            "Shared file error:",
                            error
                        );

                        res.status(404).send(
                            "File is no longer available."
                        );
                    }

                }
            );

        } catch (error) {

            console.error(error);

            res.status(500).send(
                "Server error."
            );
        }

    }
);
// =========================
// START SERVER
// =========================

app.listen(
    PORT,
    () => {

        console.log(
            `🚀 Server running at http://localhost:${PORT}`
        );

        console.log(
            `☁️ AWS S3 Bucket: ${BUCKET_NAME}`
        );

        console.log(
            `🌍 AWS Region: ${process.env.AWS_REGION}`
        );

    }
);