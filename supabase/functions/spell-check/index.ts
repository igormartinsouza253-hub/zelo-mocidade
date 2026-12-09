import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://zelo-mocidade.vercel.app",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
  "http://127.0.0.1:5173",
];

const PREVIEW_ORIGIN_PATTERN = /^https:\/\/zelo-mocidade-[a-z0-9-]+\.vercel\.app$/;

function corsHeaders(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  const extraOrigins = (Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const isAllowed =
    origin !== "" &&
    (DEFAULT_ALLOWED_ORIGINS.includes(origin) ||
      extraOrigins.includes(origin) ||
      PREVIEW_ORIGIN_PATTERN.test(origin));

  return {
    ...(isAllowed ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

async function isAuthenticated(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !anonKey) {
    throw new Error("SUPABASE_URL e SUPABASE_ANON_KEY devem ser configurados");
  }

  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: anonKey },
  });

  return response.ok;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(req) });
  }

  try {
    if (!(await isAuthenticated(req))) {
      return new Response(
        JSON.stringify({ error: "Não autenticado" }),
        { status: 401, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
      );
    }

    const { text } = await req.json();

    if (!text || typeof text !== "string") {
      return new Response(
        JSON.stringify({ error: "Text is required" }),
        { status: 400, headers: { ...corsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const AI_API_KEY = Deno.env.get("AI_API_KEY");
    const AI_API_URL = Deno.env.get("AI_API_URL");
    const AI_MODEL = Deno.env.get("AI_MODEL");
    if (!AI_API_KEY || !AI_API_URL || !AI_MODEL) {
      throw new Error("AI_API_KEY, AI_API_URL e AI_MODEL devem ser configurados");
    }

    const systemPrompt = `Você é um corretor ortográfico multilíngue.
Detecte automaticamente o idioma predominante do texto e faça as correções nesse mesmo idioma, sem traduzir nem alterar nomes próprios.
Retorne APENAS o texto corrigido, mantendo toda a formatação HTML (tags como <p>, <strong>, <em>, <u>, <mark>, <h1>, <h2>, <h3>, <ul>, <ol>, <li> e atributos de estilo).
Corrija somente erros ortográficos e gramaticais claros.
Mantenha a estrutura HTML intacta.
Não adicione explicações, apenas retorne o HTML corrigido.`;

    const response = await fetch(AI_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições excedido. Tente novamente mais tarde." }),
          { status: 429, headers: { ...corsHeaders(req), "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("Configured AI provider error:", response.status, errorText);
      return new Response(
        JSON.stringify({ error: "Erro ao processar correção ortográfica" }),
        { status: 500, headers: { ...corsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();
    const correctedText = data.choices?.[0]?.message?.content || text;

    return new Response(
      JSON.stringify({ correctedText }),
      { headers: { ...corsHeaders(req), "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Spell check error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
