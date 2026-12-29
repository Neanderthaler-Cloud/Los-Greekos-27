const { put, list, del } = require("@vercel/blob");

const PREFIX = "rounds/";

function slugName(name) {
  return (
    String(name || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "unbekannt"
  );
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch (e) {
      return {};
    }
  }
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        resolve({});
      }
    });
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    try {
      const { blobs } = await list({ prefix: PREFIX, limit: 1000 });
      const texts = await Promise.all(
        blobs.map(async (b) => {
          try {
            const r = await fetch(b.url, { cache: "no-store" });
            return r.ok ? await r.text() : "";
          } catch (e) {
            return "";
          }
        })
      );
      res.status(200).json({ text: texts.filter(Boolean).join("\n\n"), count: blobs.length });
    } catch (e) {
      res.status(500).json({ error: "Ergebnisse konnten nicht geladen werden." });
    }
    return;
  }

  if (req.method === "POST") {
    const body = await readBody(req);
    const text = typeof body.text === "string" ? body.text : "";
    const courseId = typeof body.courseId === "string" ? body.courseId : "";
    const name = typeof body.name === "string" ? body.name : "";
    if (!text.trim() || !courseId || !name) {
      res.status(400).json({ error: "Unvollständige Daten." });
      return;
    }
    const pathname = PREFIX + courseId + "__" + slugName(name) + ".txt";
    try {
      await put(pathname, text, {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "text/plain; charset=utf-8",
        cacheControlMaxAge: 0,
      });
      res.status(200).json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: "Ergebnis konnte nicht gespeichert werden." });
    }
    return;
  }

  if (req.method === "DELETE") {
    const courseId = typeof req.query.course === "string" ? req.query.course : "";
    try {
      const prefix = courseId ? PREFIX + courseId + "__" : PREFIX;
      const { blobs } = await list({ prefix, limit: 1000 });
      await Promise.all(blobs.map((b) => del(b.url)));
      res.status(200).json({ ok: true, removed: blobs.length });
    } catch (e) {
      res.status(500).json({ error: "Löschen fehlgeschlagen." });
    }
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
};
