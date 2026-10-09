import dotenv from "dotenv";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { BAS_KNOWLEDGE_BASE, BAS_SYSTEM_PROMPT } from "../config/chatBot.js";

dotenv.config();
const router = Router();

const HANDOFF_TRIGGER = "HANDOFF_TRIGGER";
const MAX_MESSAGE_LENGTH = 4000;

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again shortly." },
});

router.post("/", chatLimiter, async (req, res) => {
  const apiKey = process.env.COHERE_API_KEY;
  if (!apiKey) {
    console.error("Support chat is missing COHERE_API_KEY.");
    return res
      .status(503)
      .json({ message: "Support service is not configured." });
  }

  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      message: `Message must contain 1 to ${MAX_MESSAGE_LENGTH} characters.`,
    });
  }

  try {
    const upstream = await fetch("https://api.cohere.ai/v1/chat", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: "command-a-03-2025",
        message,
        preamble: BAS_SYSTEM_PROMPT,
        documents: BAS_KNOWLEDGE_BASE,
        temperature: 0,
      }),
    });

    if (!upstream.ok) {
      console.error(`Cohere request failed with status ${upstream.status}.`);
      return res.status(502).json({
        message: "The support service could not complete your request.",
      });
    }

    const data = await upstream.json();
    const text = typeof data.text === "string" ? data.text.trim() : "";
    if (!text) {
      console.error("Cohere response did not contain a chat message.");
      return res
        .status(502)
        .json({ message: "The support service returned an empty response." });
    }

    // The model may wrap the trigger in quotes or punctuation, so normalise it here
    // and the app only ever has to check for an exact match.
    if (text.includes(HANDOFF_TRIGGER)) {
      return res.json({ text: HANDOFF_TRIGGER });
    }

    return res.json({ text });
  } catch (error) {
    if (error.name === "TimeoutError") {
      return res
        .status(504)
        .json({ message: "The support service timed out. Please try again." });
    }
    console.error("Support chat request failed:", error.message);
    return res
      .status(502)
      .json({ message: "The support service is unavailable." });
  }
});

export default router;
