import { corsHeaders } from "../_shared/cors.ts";

const BASE = "https://gateway.gencipta.com";

const ROUTES: Record<string, { path: string; fields: string[] }> = {
  "am-send": {
    path: "/api/am-generator/send-link",
    fields: ["email"],
  },
  "am-verify": {
    path: "/api/am-generator/verify-link",
    fields: ["email", "link"],
  },
  "capcut-send-code": {
    path: "/api/capcut/send-code",
    fields: ["email", "options"],
  },
  "capcut-register": {
    path: "/api/capcut/register",
    fields: ["email", "code", "password", "options"],
  },
  "capcut-login": {
    path: "/api/capcut/login",
    fields: ["email", "password", "options"],
  },
  "capcut-account": {
    path: "/api/capcut/account",
    fields: ["session"],
  },
  "capcut-search": {
    path: "/api/capcut/search-templates",
    fields: ["keyword", "cursor", "limit"],
  },
  "capcut-detail": {
    path: "/api/capcut/template-detail",
    fields: ["templateId", "session"],
  },
};

function json(status: number, data: unknown) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json(405, {
      success: false,
      message: "Gunakan POST.",
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const apiKey = Deno.env.get("GENCIPTA_API_KEY");

    if (!supabaseUrl || !anonKey) {
      return json(500, {
        success: false,
        message: "Konfigurasi Supabase belum lengkap.",
      });
    }

    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : "";

    if (!token) {
      return json(401, {
        success: false,
        message: "Login diperlukan untuk menggunakan fitur ini.",
      });
    }

    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!userRes.ok) {
      return json(401, {
        success: false,
        message: "Sesi login tidak valid. Silakan login kembali.",
      });
    }

    const usageRes = await fetch(
      `${supabaseUrl}/rest/v1/rpc/consume_daily_usage`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: "{}",
        signal: AbortSignal.timeout(10000),
      },
    );

    const usage = await usageRes.json().catch(() => ({}));

    if (!usageRes.ok) {
      return json(429, {
        success: false,
        message: usage.message || "Tidak dapat memeriksa limit harian.",
      });
    }

    if (usage?.allowed === false) {
      return json(429, {
        success: false,
        message: `Limit harian habis (${usage.used}/${usage.limit}). Coba lagi besok atau hubungi owner.`,
      });
    }

    if (!apiKey) {
      return json(503, {
        success: false,
        message: "GENCIPTA_API_KEY belum dipasang pada Supabase.",
      });
    }

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json(400, {
        success: false,
        message: "Format JSON tidak valid.",
      });
    }

    const action = String(body.action || "");
    const route = ROUTES[action];

    if (!route) {
      return json(400, {
        success: false,
        message: "Aksi GenCipta tidak dikenal.",
      });
    }

    const payload =
      body.payload && typeof body.payload === "object" &&
        !Array.isArray(body.payload)
        ? body.payload
        : {};

    const outgoing: Record<string, unknown> = {};

    for (const field of route.fields) {
      if (payload[field] !== undefined) {
        outgoing[field] = payload[field];
      }
    }

    if (
      ["capcut-send-code", "capcut-register", "capcut-login"].includes(action) &&
      !outgoing.options
    ) {
      outgoing.options = {};
    }

    const response = await fetch(`${BASE}${route.path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(outgoing),
      signal: AbortSignal.timeout(45000),
    });

    const raw = await response.text();

    let result: Record<string, unknown>;
    try {
      result = JSON.parse(raw);
    } catch {
      result = {
        message: raw.slice(0, 1200) || "Respons API tidak dapat dibaca.",
      };
    }

    if (!response.ok) {
      return json(
        response.status >= 400 && response.status < 500
          ? response.status
          : 502,
        {
          success: false,
          message:
            result.message ||
            result.error ||
            `GenCipta merespons HTTP ${response.status}.`,
          details: result,
        },
      );
    }

    return json(200, result);
  } catch (error) {
    const err = error as Error;
    const timeout = err.name === "TimeoutError";

    return json(timeout ? 504 : 500, {
      success: false,
      message: timeout
        ? "GenCipta terlalu lama merespons. Coba lagi."
        : err.message || "Permintaan GenCipta gagal.",
    });
  }
});
