import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { supabaseAdmin } from "./supabase.js";
import { enforceDailyLimit, insertUploadRecord, countToday } from "./rate.js";
import { runReplicate } from "./replicate.js";
import { addWatermark } from "./watermark.js";
import fetch from "node-fetch";

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const {
  PORT = 8080,
  CORS_ORIGIN = "http://localhost:5173",
  SUPABASE_BUCKET_ORIGINALS,
  SUPABASE_BUCKET_RESULTS,
  MAX_IMAGE_BYTES = 8000000,
  MAX_IMAGE_SIDE = 2048,
  UPLOADS_PER_DAY = 3,
  CRON_SECRET,
  RETENTION_DAYS = 7,
} = process.env;

app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(cookieParser());
app.use(express.json());

/** ensure anonymous cookie */
app.use((req, res, next) => {
  if (!req.cookies.airasta_uid) {
    res.cookie("airasta_uid", uuidv4(), {
      httpOnly: true,
      sameSite: "Lax",
      maxAge: 1000 * 60 * 60 * 24 * 365,
    });
  }
  next();
});

app.get("/api/remaining", async (req, res) => {
  const uid = req.cookies.airasta_uid;
  try {
    const used = await countToday(uid);
    return res.json({ remaining: Math.max(0, UPLOADS_PER_DAY - used) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

/**
 * Process image:
 * - validate size
 * - upload original to Supabase (private)
 * - generate signed URL for Replicate
 * - call Replicate with dreadlock prompts + user params
 * - watermark + upload result
 * - save DB record
 */
app.post("/api/process", upload.single("image"), async (req, res) => {
  try {
    const uid = req.cookies.airasta_uid;
    await enforceDailyLimit(uid);

    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file provided" });
    if (file.size > Number(MAX_IMAGE_BYTES)) {
      return res.status(413).json({ error: "Image too large" });
    }

    // Optional: client already constrained to MAX_IMAGE_SIDE; server trusts but can skip deep checks.

    // Upload original to Supabase
    const originalPath = `orig/${uid}/${Date.now()}-${file.originalname}`;
    const up1 = await supabaseAdmin.storage
      .from(SUPABASE_BUCKET_ORIGINALS)
      .upload(originalPath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (up1.error) throw up1.error;

    // Signed URL for Replicate
    const signed = await supabaseAdmin.storage
      .from(SUPABASE_BUCKET_ORIGINALS)
      .createSignedUrl(originalPath, 60 * 10); // 10 minutes

    if (signed.error) throw signed.error;

    // Params
    const { length = 50, thickness = 50, color = "#2f2f2f" } = req.body;

    // Run Replicate (image-to-image). We pass a descriptive prompt:
    const { imageUrl: genUrl } = await runReplicate({
      imageUrl: signed.data.signedUrl,
      length: Number(length),
      thickness: Number(thickness),
      color,
    });

    // Download the generated image
    const resp = await fetch(genUrl);
    if (!resp.ok) throw new Error("Failed to download generated image");
    const genBuffer = Buffer.from(await resp.arrayBuffer());

    // Watermark
    const stamped = await addWatermark(genBuffer);

    // Upload result
    const resultPath = `result/${uid}/${Date.now()}.jpg`;
    const up2 = await supabaseAdmin.storage
      .from(SUPABASE_BUCKET_RESULTS)
      .upload(resultPath, stamped, {
        contentType: "image/jpeg",
        upsert: false,
      });

    if (up2.error) throw up2.error;

    // Signed URL to return to client
    const signedResult = await supabaseAdmin.storage
      .from(SUPABASE_BUCKET_RESULTS)
      .createSignedUrl(resultPath, 60 * 60 * 12); // 12 hours

    if (signedResult.error) throw signedResult.error;

    // Save DB record
    const params = {
      length: Number(length),
      thickness: Number(thickness),
      color,
    };
    await insertUploadRecord({ uid, originalPath, resultPath, params });

    res.json({ imageUrl: signedResult.data.signedUrl });
  } catch (err) {
    console.error(err);
    if (err.code === "LIMIT") {
      return res.status(429).json({ error: "Daily upload limit reached" });
    }
    res.status(500).json({ error: "Server error" });
  }
});

// Simple secured cleanup endpoint (call daily via external cron)
app.post("/tasks/cleanup", async (req, res) => {
  const token = req.headers["x-cron-secret"];
  if (!CRON_SECRET || token !== CRON_SECRET)
    return res.status(401).json({ error: "Unauthorized" });

  const days = Number(RETENTION_DAYS);
  // Delete DB rows older than retention; delete storage files accordingly
  // We keep this minimal; table has paths, so we remove matching objects
  // Implementation in cleanup.js:
  const { cleanup } = await import("./cleanup.js");
  const summary = await cleanup(days);
  res.json(summary);
});

app.listen(PORT, () => {
  console.log(`AI Rasta backend on :${PORT}`);
});
