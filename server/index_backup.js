
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json({ limit: "1mb" }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const sleep = (ms) =>
  new Promise(resolve => setTimeout(resolve, ms));

// Deteksi error sementara dari Gemini
function isTemporaryError(error) {
  const message = String(error?.message || error);

  return (
    message.includes("503") ||
    message.includes("429") ||
    message.includes("UNAVAILABLE") ||
    message.includes("RESOURCE_EXHAUSTED")
  );
}

// Endpoint pengecekan server
app.get("/", (req, res) => {
  res.json({
    message: "FiqAi Backend is running!",
    status: "online"
  });
});

// Chat endpoint dengan streaming dan retry
app.post("/api/chat", async (req, res) => {
  const { message, history = [] } = req.body;

  if (
    !message ||
    typeof message !== "string" ||
    !message.trim()
  ) {
    return res.status(400).json({
      error: "Pesan tidak boleh kosong."
    });
  }

  if (!Array.isArray(history)) {
    return res.status(400).json({
      error: "Riwayat percakapan tidak valid."
    });
  }

  const contents = [
    ...history.slice(-10),
    {
      role: "user",
      parts: [{ text: message.trim() }]
    }
  ];

  let iterator;
  let firstChunk;
  let connected = false;

  // Maksimal 3 percobaan
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      console.log(`Menghubungi Gemini... Percobaan ${attempt}/3`);

      const response = await ai.models.generateContentStream({
        model: "gemini-3.5-flash-lite",
        contents,
        config: {
          systemInstruction:
            "Kamu adalah FiqAi, asisten AI yang ramah, cerdas, dan membantu. Jawab menggunakan bahasa pengguna. Berikan jawaban yang jelas, langsung, dan mudah dipahami.",
          temperature: 0.7,
          maxOutputTokens: 1024
        }
      });

      iterator = response[Symbol.asyncIterator]();

      // Tunggu potongan jawaban pertama sebelum membuka streaming
      firstChunk = await iterator.next();

      connected = true;
      break;

    } catch (error) {
      console.error("Gemini error:", error.message);

      if (!isTemporaryError(error) || attempt === 3) {
        break;
      }

      const delay = 1000 * Math.pow(2, attempt - 1);

      console.log(`Gemini sibuk. Mencoba lagi dalam ${delay} ms...`);

      await sleep(delay);
    }
  }

  if (!connected) {
    return res.status(503).json({
      error: "Gemini sedang sibuk. Silakan coba lagi dalam beberapa saat."
    });
  }

  // Mulai mengirim streaming
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Accel-Buffering", "no");

  try {
    if (!firstChunk.done && firstChunk.value?.text) {
      res.write(firstChunk.value.text);
    }

    while (true) {
      const { value, done } = await iterator.next();

      if (done) break;

      if (value?.text) {
        res.write(value.text);
      }
    }

    res.end();

  } catch (error) {
    console.error("Streaming error:", error.message);

    if (!res.destroyed) {
      res.write("\n\nMaaf, koneksi ke AI terputus. Silakan coba lagi.");
      res.end();
    }
  }
});

// Jalankan server
app.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("   FiqAi Backend is running!");
  console.log(`   http://localhost:${PORT}`);
  console.log("--------------------------------");
});
