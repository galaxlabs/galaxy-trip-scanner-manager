export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }

  if ((req.method || "GET").toUpperCase() !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const startedAt = Date.now();
  const baseUrl = process.env.FRAPPE_BASE_URL || "https://tms.galaxylabs.online";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetch(`${baseUrl}/api/method/ping`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {}

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-store");
    return res.status(response.ok ? 200 : 503).json({
      ok: response.ok,
      status: response.status,
      base_url: baseUrl,
      latency_ms: Date.now() - startedAt,
      response: payload || text.slice(0, 300),
    });
  } catch (error) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({
      ok: false,
      base_url: baseUrl,
      latency_ms: Date.now() - startedAt,
      error: error?.name === "AbortError" ? "Backend health check timed out" : String(error?.message || error),
    });
  } finally {
    clearTimeout(timeout);
  }
}
