const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
};

export function createResponse(statusCode, body, contentType) {
  return {
        statusCode,
        body,
        headers: {
            ...CORS_HEADERS,
            "Content-Type": contentType,
        },
    };
}


export const handler = async (event) => {
  const {
    owner,
    repo,
    token = process.env.GH_TOKEN,
    size,
    count,
    columns,
  } = event.queryStringParameters || {};

  if (event.httpMethod === 'OPTIONS') {
    return createResponse(204, "", "text/plain");
  }

  if (!owner || !repo) {
    return createResponse(400, JSON.stringify({ error: "Bad request", message: "Missing parameters" }), "application/json");
  }

  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contributors?per_page=100`;
    const res = await fetch(apiUrl, { headers });

    if (!res.ok) {
      const errText = await res.text();
      return createResponse(
        res.status,
        JSON.stringify({ error: "GitHub API error", status: res.status, details: errText }),
        "application/json"
      );
    }

    const data = await res.json();
    const contributors = Array.isArray(data)
      ? data.map((c) => ({ login: c.login, avatar_url: c.avatar_url })).filter(Boolean)
      : [];

    const LIMIT = Math.max(1, Math.min(contributors.length, Number(count) || 100));
    const list = contributors.slice(0, LIMIT);

    const S = Math.max(24, Math.min(200, Number(size) || 64));
    const GAP = Math.round(S * 0.5);
     const PADDING = Math.round(S * 0.5);
     const COLS = Math.max(1, Math.min(20, Number(columns) || Math.ceil(Math.sqrt(list.length || 1))));
     const ROWS = Math.ceil((list.length || 1) / COLS);
 
     const labelH = Math.round(S * 0.35);
     const cellH = S + labelH + GAP;
     const width = PADDING * 2 + COLS * S + (COLS - 1) * GAP;
     const height = PADDING * 2 + ROWS * cellH - GAP;

     const items = list.map((c, i) => {
       const col = i % COLS;
       const row = Math.floor(i / COLS);
       const x = PADDING + col * (S + GAP);
       const y = PADDING + row * cellH;
       const cx = x + S / 2;
       const cy = y + S / 2;
       const textY = y + S + Math.max(12, Math.round(labelH * 0.7));
       const safeLogin = (c.login || "").replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
       const href = c.avatar_url;
       const profile = `https://github.com/${encodeURIComponent(c.login)}`;
       const clipId = `clip-${i}`;
       return `\n  <g>\n    <defs>\n      <clipPath id="${clipId}" clipPathUnits="userSpaceOnUse">\n        <circle cx="${cx}" cy="${cy}" r="${S / 2}"/>\n      </clipPath>\n    </defs>\n    <a href="${profile}" xlink:href="${profile}" target="_blank" rel="noopener noreferrer" style="cursor:pointer">\n      <image href="${href}" x="${x}" y="${y}" width="${S}" height="${S}" clip-path="url(#${clipId})"/>\n-      <text x="${cx}" y="${textY}" text-anchor="middle" font-size="${Math.max(8, Math.round(S * 0.18))}" fill="#888" font-family="-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">${safeLogin}</text>\n    </a>\n  </g>`;
     }).join("");

    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n  <rect width="100%" height="100%" fill="#fff"/>${items}\n</svg>`;

    return createResponse(200, svg, "image/svg+xml; charset=utf-8");
  } catch (err) {
    return createResponse(500, JSON.stringify({ error: "Server error", message: String(err && err.message || err) }), "application/json");
  }
};
