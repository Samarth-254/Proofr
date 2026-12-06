import { z } from 'zod';

export const GeminiCvResultSchema = z.object({
  name: z.string().default(''),
  college: z.string().default(''),
  graduationYear: z.string().default('2026'),
  pastCompanies: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  lookingForRole: z.string().default(''),
  whatBuiltProudOf: z.string().default(''),
  whySmallStartups: z.string().default(''),
  githubUrl: z.string().default(''),
  portfolioUrl: z.string().default(''),
  whatWeRead: z
    .array(
      z.object({
        field: z.string(),
        value: z.string(),
        snippet: z.string(),
      })
    )
    .default([]),
  spikes: z
    .array(
      z.object({
        text: z.string(),
        tags: z.array(z.string()).default([]),
        pinned: z.boolean().default(true),
      })
    )
    .default([]),
});

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    college: { type: 'STRING' },
    graduationYear: { type: 'STRING' },
    pastCompanies: { type: 'ARRAY', items: { type: 'STRING' } },
    skills: { type: 'ARRAY', items: { type: 'STRING' } },
    lookingForRole: { type: 'STRING' },
    whatBuiltProudOf: { type: 'STRING' },
    whySmallStartups: { type: 'STRING' },
    githubUrl: { type: 'STRING' },
    portfolioUrl: { type: 'STRING' },
    whatWeRead: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          field: { type: 'STRING' },
          value: { type: 'STRING' },
          snippet: { type: 'STRING' },
        },
        required: ['field', 'value', 'snippet'],
      },
    },
    spikes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING' },
          tags: { type: 'ARRAY', items: { type: 'STRING' } },
          pinned: { type: 'BOOLEAN' },
        },
        required: ['text', 'tags', 'pinned'],
      },
    },
  },
  required: [
    'name',
    'college',
    'graduationYear',
    'pastCompanies',
    'skills',
    'lookingForRole',
    'whatBuiltProudOf',
    'whatWeRead',
    'spikes',
  ],
};

const SYSTEM_PROMPT = `You are a precise resume/CV parser for an Indian startup outreach platform.
Read the attached PDF resume (using vision + text) and extract ONLY factual information visible in the document.
CRITICAL RULES:
- Never invent or guess facts not in the resume.
- pastCompanies: Include ONLY actual companies/employers where the candidate worked or interned (from Experience). NEVER include tools/platforms like Postman, GitHub, Vercel, or Google Cloud Platform as pastCompanies.
- college: Full institution name (and common abbreviation if helpful, e.g. "Maharaja Agrasen Institute of Technology (MAIT), Delhi").
- graduationYear: 4-digit expected/actual graduation year from Education.
- skills: Technical languages, frameworks, databases, and tools listed.
- whatWeRead: 4-6 key extracted facts, each with { field, value, snippet } where snippet is an exact short quote from the resume.
- spikes: Top 5 strongest proof-of-work bullet points from the candidate's Experience, Projects, or Coding Profiles (prioritizing concrete metrics, ownership, shipped products, and recency). Set pinned: true for top 3 and false for 4-5. Tags must be chosen from ["metrics", "ownership", "brand", "recency"].
- Do NOT include personal phone numbers or street addresses anywhere in the output.`;

/**
 * Parse a PDF Buffer directly via Gemini 2.5 Flash multimodal vision + structured schema.
 */
export async function parseCvPdfWithGemini(
  pdfBuffer,
  { geminiApiKey = process.env.GEMINI_API_KEY, fetchImpl = fetch } = {}
) {
  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: pdfBuffer.toString('base64'),
              },
            },
            { text: 'Extract the structured candidate profile and top 5 Spikes from this resume PDF.' },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_RESPONSE_SCHEMA,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini PDF parse failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error('Gemini returned empty response for PDF');
  }

  const parsed = GeminiCvResultSchema.parse(JSON.parse(rawJson));
  return {
    ...parsed,
    spikes: parsed.spikes.slice(0, 5),
    parser: 'gemini-3.5-flash-lite-vision',
  };
}
