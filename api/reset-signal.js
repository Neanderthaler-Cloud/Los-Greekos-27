const { put, list } = require("@vercel/blob");

const PATHNAME = "reset-signal.json";

async function readSignal() {
  try {
    const { blobs } = await list({ prefix: PATHNAME, limit: 10 });
    const match = blobs.find((b) => b.pathname === PATHNAME);
    if (!match) return { resetAt: 0 };
    const res = await fetch(match.url, { cache: "no-store" });
    if (!res.ok) return { resetAt: 0 };
    const data = await res.json();
    return { resetAt: Number(data && data.resetAt) || 0 };
  } catch (e) {
    return { resetAt: 0 };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") {
    const data = await readSignal();
    res.status(200).json(data);
    return;
  }
  if (req.method === "POST") {
    const resetAt = Date.now();
    try {
      await put(PATHNAME, JSON.stringify({ resetAt }), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        cacheControlMaxAge: 0,
      });
      res.status(200).json({ resetAt });
    } catch (e) {
      res.status(500).json({ error: "Reset-Signal konnte nicht gespeichert werden." });
    }
    return;
  }
  res.status(405).json({ error: "Method not allowed" });
};
