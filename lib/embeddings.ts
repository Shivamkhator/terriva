// lib/embeddings.ts
import "server-only";
import { prisma } from "./prisma";
import type { Period, DailyFlow } from "@prisma/client";
import { genAI } from "./gemini";

function serializeVector(vector: number[]): string {
  if (
    !Array.isArray(vector) ||
    vector.length === 0 ||
    !vector.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    throw new Error("Invalid embedding vector");
  }
  return `[${vector.join(",")}]`;
}

export async function createEmbedding(text: string): Promise<number[]> {
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
  const result = await model.embedContent(text);
  return result.embedding.values;
}

export async function deleteEmbedding(
  userId: string,
  source: "period" | "flow" | "insight",
  sourceId: string,
) {
  await prisma.embedding.deleteMany({
    where: { userId, source, sourceId },
  });
}

// Helper to embed period data (replaces any stale embedding for the same period)
export async function embedPeriodData(period: Period) {
  const content = `Period from ${period.startDate.toDateString()}${
    period.endDate ? ` to ${period.endDate.toDateString()}` : " (ongoing)"
  }`;

  const vector = await createEmbedding(content);
  const vectorString = serializeVector(vector);

  await prisma.$transaction([
    prisma.embedding.deleteMany({
      where: { userId: period.userId, source: "period", sourceId: period.id },
    }),
    prisma.$executeRaw`
      INSERT INTO "Embedding" ("id", "userId", "source", "sourceId", "content", "vector", "createdAt")
      VALUES (gen_random_uuid()::text, ${period.userId}, ${"period"}, ${period.id}, ${content}, ${vectorString}::vector, NOW())
    `,
  ]);
}

// Helper to embed daily flow data (replaces any stale embedding for the same flow)
export async function embedDailyFlow(flow: DailyFlow) {
  const intensityText = ["None", "Light", "Medium", "Heavy"][flow.intensity] ?? "Unknown";
  const content = `Flow on ${flow.date.toDateString()}: ${intensityText} intensity`;

  const vector = await createEmbedding(content);
  const vectorString = serializeVector(vector);

  await prisma.$transaction([
    prisma.embedding.deleteMany({
      where: { userId: flow.userId, source: "flow", sourceId: flow.id },
    }),
    prisma.$executeRaw`
      INSERT INTO "Embedding" ("id", "userId", "source", "sourceId", "content", "vector", "createdAt")
      VALUES (gen_random_uuid()::text, ${flow.userId}, ${"flow"}, ${flow.id}, ${content}, ${vectorString}::vector, NOW())
    `,
  ]);
}

// Semantic search function
export async function searchUserData(userId: string, query: string, limit = 5) {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const vector = await createEmbedding(query);
  const vectorString = serializeVector(vector);

  return await prisma.$queryRaw<
    {
      id: string;
      content: string;
      source: string;
      sourceId: string;
      similarity: number;
    }[]
  >`
    SELECT 
      id, 
      content, 
      source,
      "sourceId",
      1 - ((vector::halfvec(3072)) <=> ${vectorString}::halfvec(3072)) as similarity
    FROM "Embedding"
    WHERE "userId" = ${userId}
    ORDER BY (vector::halfvec(3072)) <=> ${vectorString}::halfvec(3072)
    LIMIT ${safeLimit}
  `;
}
