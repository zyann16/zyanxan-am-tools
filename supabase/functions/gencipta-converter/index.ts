import { corsHeaders } from "../_shared/cors.ts";

const BASE = "https://gateway.gencipta.com";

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
    return json(405, { success: false, message: "Gunakan POST." });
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
        message: "Login diperlukan.",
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
        message: `Limit harian habis (${usage.used}/${usage.limit}).`,
      });
    }

    if (!apiKey) {
      return json(503, {
        success: false,
        message: "GENCIPTA_API_KEY belum dipasang pada Supabase.",
      });
    }

    const kind = new URL(req.url).searchParams.get("type");
    const path = kind === "image"
      ? "/api/v2/converter/image"
      : kind === "pdf"
      ? "/api/v2/converter/pdf"
      : null;

    if (!path) {
      return json(400, {
        success: false,
        message: "Jenis converter tidak valid.",
      });
    }

    const contentType = req.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
      return json(400, {
        success: false,
        message: "File harus dikirim sebagai multipart/form-data.",
      });
    }

    const incoming = await req.formData();
    const file = incoming.get("file");

    if (!(file instanceof File)) {
      return json(400, {
        success: false,
        message: "File tidak ditemukan.",
      });
    }

    if (file.size > 20 * 1024 * 1024) {
      return json(413, {
        success: false,
        message: "Ukuran file maksimal 20 MB.",
      });
    }

    const outgoing = new FormData();
    outgoing.append("file", file, file.name);

    for (const [key, value] of incoming.entries()) {
      if (key !== "file" && typeof value === "string") {
        outgoing.append(key, value);
      }
    }

    const upstream = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "*/*",
      },
      body: outgoing,
      signal: AbortSignal.timeout(90000),
    });

    if (!upstream.ok) {
      const message = await upstream.text();
      return json(
        upstream.status >= 400 && upstream.status < 500
          ? upstream.status
          : 502,
        {
          success: false,
          message: message.slice(0, 1200) ||
            `Converter gagal (HTTP ${upstream.status}).`,
        },
      );
    }

    const headers = new Headers(corsHeaders);
    headers.set(
      "Content-Type",
      upstream.headers.get("content-type") || "application/octet-stream",
    );
    headers.set("Cache-Control", "no-store");

    const disposition = upstream.headers.get("content-disposition");
    if (disposition) {
      headers.set("Content-Disposition", disposition);
    }

    return new Response(upstream.body, {
      status: 200,
      headers,
    });
  } catch (error) {
    const err = error as Error;
    const timeout = err.name === "TimeoutError";

    return json(timeout ? 504 : 500, {
      success: false,
      message: timeout
        ? "Konversi terlalu lama. Coba file yang lebih kecil."
        : err.message || "Konversi gagal.",
    });
  }
});
