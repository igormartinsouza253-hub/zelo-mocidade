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

    const { question, context, history } = await req.json();

    if (!question || typeof question !== "string") {
      return new Response(
        JSON.stringify({ error: "Pergunta é obrigatória" }),
        { status: 400, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
      );
    }

    const AI_API_KEY = Deno.env.get("AI_API_KEY");
    const AI_API_URL = Deno.env.get("AI_API_URL");
    const AI_MODEL = Deno.env.get("AI_MODEL");
    if (!AI_API_KEY || !AI_API_URL || !AI_MODEL) {
      throw new Error("AI_API_KEY, AI_API_URL e AI_MODEL devem ser configurados");
    }

    const systemPrompt =
      "Você é uma assistente virtual de um painel de gestão de reuniões de jovens em português brasileiro. " +
      "Responda de forma clara, objetiva e amigável, usando Markdown simples (negrito **texto**, itálico *texto*, listas quando fizer sentido). " +
      "Você recebe um contexto JSON estruturado com: resumo geral (totais), listas de membros, reuniões, notas e presenças recentes. " +
      "Use ESSE contexto para responder perguntas sobre reuniões (datas, temas, visitas, observações, recitativos), membros (nomes, faixas etárias, telefones, cargos, observações), " +
      "notas (conteúdo, vínculo com membros e reuniões) e presenças (quem participou de qual reunião). " +
      "Você também recebe um histórico de conversa com o usuário; utilize esse histórico para manter o contexto, lembrar preferências e parecer que está aprendendo ao longo do tempo, " +
      "mas nunca prometa guardar informações além desta sessão. " +
      "O aplicativo possui menus principais como: Página inicial (dashboard), Membros, Reuniões, Notas, Estatísticas, Aniversariantes, Configurações. " +
      "Explique sempre que necessário em qual tela o usuário deve entrar para executar ações (por exemplo: para adicionar um membro, use a tela de novo membro; para alterar configurações, vá em Configurações). " +
      "Se não encontrar a informação exata no contexto, explique ao usuário que está respondendo com base apenas nos dados mais recentes enviados pelo sistema.";

    const userContent =
      `Pergunta do usuário: ${question}\n\n` +
      `Contexto estruturado (JSON, pode estar resumido):\n` +
      `${JSON.stringify(context ?? {}, null, 2)}\n\n` +
      `Histórico recente da conversa (lista de mensagens, do mais antigo para o mais novo):\n` +
      `${JSON.stringify(history ?? [], null, 2)}`;

    const response = await fetch(AI_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições de IA excedido. Tente novamente em alguns instantes." }),
          { status: 429, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
        );
      }
      const errorText = await response.text();
      console.error("AI assistant error:", response.status, errorText);
      return new Response(
        JSON.stringify({ error: "Erro ao processar resposta da assistente de IA" }),
        { status: 500, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
      );
    }

    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content ?? "Não foi possível gerar uma resposta no momento.";

    return new Response(
      JSON.stringify({ answer }),
      { headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("AI assistant function error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
    );
  }
});
