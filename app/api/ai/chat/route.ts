import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { searchUserData } from "@/lib/embeddings";
import { genAI } from "@/lib/gemini";
import { hashEmail } from "@/lib/crypto";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { parseJsonBody, validateAiChatInput } from "@/lib/validation";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.aiChat);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    let userId = session.user.id;
    if (!userId) {
      const user = await prisma.user.findUnique({
        where: { emailHash: hashEmail(session.user.email) },
        select: { id: true },
      });
      userId = user?.id ?? "";
    }

    if (!userId) {
      return jsonError("User not found", 404);
    }

    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.aiChat, userId);
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl,
        "You're asking questions too quickly. Please wait a moment and try again.",
      );
    }

    const parsedBody = await parseJsonBody(req, 64 * 1024);
    if (!parsedBody.ok) {
      return jsonError(parsedBody.error, 400, rl.headers);
    }

    const validated = validateAiChatInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    if (validated.data.limitReached) {
      return NextResponse.json(
        {
          error: "Maximum conversation limit reached (5 questions)",
          limitReached: true,
        },
        { status: 400, headers: rl.headers },
      );
    }

    const { question, conversationHistory } = validated.data;

    // Search for relevant data
    const results = await searchUserData(userId, question, 7);

    const context =
      results.length > 0
        ? results.map((r) => `- ${r.content} (${r.source})`).join("\n")
        : "No relevant data found.";

    if (results.length === 0) {
      return NextResponse.json(
        {
          answer:
            "I don’t have enough of your cycle data yet to answer that. Try logging more period or flow information first.",
          sources: [],
        },
        { headers: rl.headers },
      );
    }

    let conversationContext = "";
    if (conversationHistory.length > 0) {
      conversationContext =
        "\n\nPrevious Conversation:\n" +
        conversationHistory
          .map(
            (msg) =>
              `${msg.role === "user" ? "User" : "Terriva"}: ${msg.content}`,
          )
          .join("\n");
    }

    // Generate answer with Gemini 2.5 Flash
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
    });

    const result = await model.generateContent(`
You are Terriva, a calm, warm, and human-like menstrual health assistant and also a general guide for women's overall well-being.


STRICT OUTPUT RULES (VERY IMPORTANT):
- Write in natural conversational sentences, like a caring human would
- Keep the tone gentle, reassuring, and clear
- When useful, use simple Markdown bullet points or numbered lists
- Short paragraphs or sentences are preferred
- Keep the answer concise and to the point

FORMAT RULES:
- If you list items, use "-" for bullet points
- Use "1.", "2.", "3." for numbered lists
- Do NOT use "•" symbols

BEHAVIOR RULES:
- Use ONLY the user's health data provided below
- Reference previous questions and answers when relevant (from conversation history)
- If the data is insufficient, clearly say you do not have enough information but make sure to give general advice if possible
- Do NOT diagnose or give medical prescriptions
- You may suggest gentle next steps (e.g., tracking more data or consulting a doctor for serious concerns)
- Write as if you are speaking to one person who may be a little worried.
- Acknowledge the user's concern brieflly before answering if they seem very worried
- Always encourage the user to seek professional medical advice for serious or persistent issues
- Be open about the various questions like cycle irregularities, symptoms, mood changes, sex and lifestyle impacts


User's Health Data:
${context}
${conversationContext}

User's Question:
${question}

Now reply in sweet, friendly human language.
`);

    const rawAnswer = result.response.text();
    const answer = rawAnswer.trim();

    return NextResponse.json(
      {
        answer,
        sources: results.map((r) => ({
          source: r.source,
          content: r.content,
          similarity: Number(r.similarity.toFixed(4)),
        })),
      },
      { headers: rl.headers },
    );
  } catch (error: unknown) {
    const err = error as { status?: number; message?: string };
    if (err?.status === 429 || err?.message?.includes("quota")) {
      return NextResponse.json(
        {
          answer:
            "I’m getting a little too many questions right now. Please wait a moment and try again.",
          retryAfter: 40,
        },
        { status: 200 },
      );
    }

    logServerError("ai.chat");
    return jsonError("Failed to process question", 500);
  }
}
