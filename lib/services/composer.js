import { routeContactChannel } from './router.js';

/**
 * Fact-grounded cold email composer (Google Gemini when GEMINI_API_KEY is set,
 * with offline fallback for keyless tests) & quality linter.
 * Every personalized phrase maps to a sourced footnote [1], [2], ...
 */

export const TONES = ['crisp', 'warm', 'builder', 'research'];

const BUZZWORDS = [
  'synergy',
  'disrupt',
  'rockstar',
  'ninja',
  'guru',
  'game-changer',
  'paradigm shift',
  'passionate self-starter',
  'circle back',
];

export function stripFootnotes(text = '') {
  return String(text || '')
    .replace(/\s*\[(\d+)\]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function countWords(text = '') {
  const clean = stripFootnotes(text);
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function collectVerifiedFootnotes(startup, founder) {
  const footnotes = [];
  let idx = 1;
  const push = (label, text, sourceUrl) => {
    if (!text || !sourceUrl) return;
    footnotes.push({ id: idx++, label, text, sourceUrl });
  };

  for (const h of (founder?.publicHooks || []).slice(0, 2)) {
    push(`PUBLIC HOOK (${h.publishedAt})`, `${h.title} — ${h.summary}`, h.sourceUrl);
  }
  for (const p of (founder?.pastCompanies || []).slice(0, 2)) {
    push('PAST COMPANY', `${founder.name} previously worked at ${p.text}`, p.sourceUrl);
  }
  for (const e of (founder?.education || []).slice(0, 1)) {
    push('EDUCATION', `${founder.name} studied at ${e.text}`, e.sourceUrl);
  }
  if (startup?.entryLevelFriendly?.flag && startup.entryLevelFriendly.evidence) {
    push('ENTRY-LEVEL ROLE', startup.entryLevelFriendly.evidence.text, startup.entryLevelFriendly.evidence.sourceUrl);
  }
  for (const s of (startup?.stackSignals || []).slice(0, 1)) {
    push('STACK SIGNAL', s.text, s.sourceUrl);
  }
  if (startup?.whatTheyBuild?.text && startup.whatTheyBuild.sourceUrl) {
    push('COMPANY FACT', startup.whatTheyBuild.text, startup.whatTheyBuild.sourceUrl);
  }

  return footnotes;
}

/**
 * Compose a fact-grounded cold email draft (<120 words for T1-T3, or ~60-word fallback channel
 * message for T4/T5/unknown via router gating).
 */
export async function composeDraft({
  profile,
  startup,
  founder,
  emailEvidence = null,
  roleChannels = [],
  tone = 'crisp',
  geminiApiKey = process.env.GEMINI_API_KEY,
  fetchImpl = fetch,
}) {
  const safeTone = TONES.includes(tone) ? tone : 'crisp';
  const footnotes = collectVerifiedFootnotes(startup, founder);
  const route = routeContactChannel({ founder, startup, emailEvidence, roleChannels });
  const isFallbackChannel = route.mode === 'fallback_channel';

  if (footnotes.length === 0) {
    return {
      tone: safeTone,
      subject: '',
      body: '',
      footnotes: [],
      insufficientFacts: true,
      channelMode: route.mode,
      targetChannel: route.fallbackChannel,
      tier: route.tier,
      message: 'Not enough verified facts on file to draft a personalized message.',
    };
  }

  const firstName = (founder?.name || 'there').split(/\s+/)[0];
  const pinnedSpikes = (profile?.spikes || [])
    .filter((s) => s.pinned !== false)
    .map((s) => s.text)
    .slice(0, 3);
  const sig = profile?.signature || `Best,\n${profile?.name || 'Candidate'}`;

  if (geminiApiKey) {
    const toneGuide = {
      crisp: 'Direct, punchy, zero fluff, respects founder time.',
      warm: 'Genuine, collegial, appreciative without sounding sycophantic.',
      builder: 'Engineer-to-engineer, technical, focused on shipping and architecture.',
      research: 'Analytical, thoughtful observation on their product/market.',
    }[safeTone];

    const lengthRule = isFallbackChannel
      ? `1. This founder's personal email is NOT verified (${route.tier}), so write a concise ~55-word message for their fallback channel (${route.fallbackChannel.label}) asking to connect or be routed to ${founder?.name}. Total subject + body MUST be <= 68 words.`
      : '1. Total length of subject + body MUST be under 115 words.';

    const prompt = [
      'You write cold outreach for an engineering candidate targeting an Indian startup founder.',
      'STRICT RULES:',
      lengthRule,
      '2. Use ONLY the numbered verified facts below for any claim about the founder or startup. Never invent facts, metrics, or backgrounds.',
      '3. Cite each used fact inline with its exact marker like [1] or [2]. Use at least [1].',
      '4. Tailor the pitch using the candidate profile and Spikes below.',
      '5. End with one clear, low-friction 10-minute chat ask and the exact signature provided.',
      '6. Avoid clichés: synergy, disrupt, rockstar, ninja, guru, game-changer.',
      `Tone: ${safeTone} (${toneGuide})`,
      '',
      `Founder: ${founder?.name} (${founder?.role || 'Founder'}) at ${startup?.name} (${startup?.city || 'India'}, ${startup?.sector || ''})`,
      'Verified Facts:',
      ...footnotes.map((f) => `[${f.id}] (${f.label}) ${f.text}`),
      '',
      `Candidate: ${profile?.name || 'Engineering Candidate'} (${profile?.college || 'University'})`,
      `Target role: ${profile?.lookingForRole || 'Software Engineering Intern / New Grad'}`,
      `Skills: ${(profile?.skills || []).join(', ') || 'Software Engineering'}`,
      `Why small startups: ${profile?.whySmallStartups || 'High ownership'}`,
      `Candidate Spikes:\n${pinnedSpikes.map((s) => `- ${s}`).join('\n') || '- Built production full-stack projects'}`,
      `Signature to end with:\n${sig}`,
      '',
      'Return valid JSON ONLY: {"subject":"...","body":"..."}',
    ].join('\n');

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(rawText);
        if (parsed?.subject && parsed?.body) {
          return {
            tone: safeTone,
            subject: String(parsed.subject).trim().slice(0, 180),
            body: String(parsed.body).trim(),
            footnotes,
            channelMode: route.mode,
            targetChannel: isFallbackChannel ? route.fallbackChannel : { kind: 'direct_email', label: route.primaryMaskedEmail },
            tier: route.tier,
            generator: 'gemini-3.5-flash-lite',
          };
        }
      }
    } catch {
      // Fall through to grounded fallback if Gemini request fails transiently
    }
  }

  // Keyless / offline fallback (used in unit tests or if GEMINI_API_KEY is unset)
  const lead = footnotes[0];
  const spikeLine =
    pinnedSpikes[0] ||
    profile?.whatBuiltProudOf ||
    `Final-year engineering student at ${profile?.college || 'university'} shipping ${(profile?.skills || []).slice(0, 3).join(', ') || 'full-stack'} systems.`;
  const roleLabel = profile?.lookingForRole || 'an engineering internship / new-grad role';

  if (isFallbackChannel) {
    const shortSpike = spikeLine.split(/\s+/).slice(0, 14).join(' ');
    const subject = `${startup.name} — ${roleLabel}`;
    const body = `Hi ${startup.name} team,\n\nSaw ${lead.text.slice(0, 90)} [${lead.id}]. I ${shortSpike.toLowerCase().replace(/^i\s+/i, '')}.\n\nCould you route this to ${firstName} re: ${roleLabel}?\n\n${sig}`;
    return {
      tone: safeTone,
      subject,
      body,
      footnotes,
      channelMode: 'fallback_channel',
      targetChannel: route.fallbackChannel,
      tier: route.tier,
      generator: 'fallback-template',
    };
  }

  const tieIn = footnotes.length > 1 ? ` Noticed ${footnotes[1].text.toLowerCase()} [${footnotes[1].id}].` : '';
  const subject =
    safeTone === 'builder'
      ? `${startup.name} × ${profile?.name || 'Engineer'} (proof of work)`
      : `Quick question re: ${startup.name}`;
  const body = `Hi ${firstName},\n\nSaw ${lead.text} [${lead.id}].${tieIn}\n\nQuick proof of work: ${spikeLine}\n\nOpen to a 10-minute chat this week on ${roleLabel} at ${startup.name}?\n\n${sig}`;

  return {
    tone: safeTone,
    subject,
    body,
    footnotes,
    channelMode: 'direct_email',
    targetChannel: { kind: 'direct_email', label: route.primaryMaskedEmail },
    tier: route.tier,
    generator: 'fallback-template',
  };
}

/**
 * Live quality linter for drafts.
 */
export function lintDraft({ subject = '', body = '', footnotes = [] }) {
  const cleanBody = stripFootnotes(body);
  const words = countWords(`${subject} ${cleanBody}`);
  const lower = `${subject} ${cleanBody}`.toLowerCase();

  const foundBuzzwords = BUZZWORDS.filter((b) => lower.includes(b));
  const hasPlaceholder = /\[insert|{{|TODO/i.test(cleanBody);
  const hasCta = /\?/.test(cleanBody) || /\b(chat|call|connect|minutes|meet)\b/i.test(cleanBody);
  const hasFootnote = Array.isArray(footnotes) && footnotes.length > 0;

  const checks = [
    {
      id: 'grounded',
      label: 'Grounded in >= 1 sourced fact',
      pass: hasFootnote,
    },
    {
      id: 'length',
      label: `Under 120 words (${words} words)`,
      pass: words > 10 && words <= 120,
    },
    {
      id: 'buzzwords',
      label: 'No clichés or buzzwords',
      pass: foundBuzzwords.length === 0 && !hasPlaceholder,
    },
    {
      id: 'cta',
      label: 'Clear, single ask',
      pass: hasCta,
    },
  ];

  return {
    ok: checks.every((c) => c.pass),
    wordCount: words,
    foundBuzzwords,
    checks,
  };
}
