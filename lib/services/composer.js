/**
 * Deterministic, fact-grounded cold email composer & quality linter.
 * Zero paid LLM calls. Every personalized phrase maps to a sourced footnote.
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

/**
 * Compose a fact-grounded cold email draft (<120 words) with numbered footnotes.
 * @param {Object} params
 * @param {Object} params.profile
 * @param {Object} params.startup
 * @param {Object} params.founder
 * @param {string} [params.tone]
 * @returns {{ tone: string, subject: string, body: string, footnotes: Array<{ id: number, label: string, text: string, sourceUrl: string }> }}
 */
export function composeDraft({ profile, startup, founder, tone = 'crisp' }) {
  const safeTone = TONES.includes(tone) ? tone : 'crisp';
  const firstName = (founder?.name || 'there').split(/\s+/)[0];
  const footnotes = [];
  let fnIdx = 1;

  const addFootnote = (label, text, sourceUrl) => {
    const id = fnIdx++;
    footnotes.push({ id, label, text, sourceUrl });
    return `[${id}]`;
  };

  // 1. Sourced opener (prefer dated public hook, else pastCompanies/education, else whatTheyBuild)
  let opener = '';
  const topHook = (founder?.publicHooks || [])[0];
  const topPast = (founder?.pastCompanies || [])[0];
  const topEdu = (founder?.education || [])[0];
  const whatBuild = startup?.whatTheyBuild;

  const hasHiringTieIn = Boolean(
    (startup?.entryLevelFriendly?.flag && startup?.entryLevelFriendly?.evidence) ||
      (startup?.stackSignals || []).length > 0
  );

  if (!topHook && !topPast && !topEdu && !whatBuild?.text && !hasHiringTieIn) {
    return {
      tone: safeTone,
      subject: '',
      body: '',
      footnotes: [],
      insufficientFacts: true,
      message: 'Not enough verified facts on file to draft a personalized email.',
    };
  }

  if (topHook) {
    const marker = addFootnote(
      `PUBLIC HOOK (${topHook.publishedAt})`,
      topHook.title,
      topHook.sourceUrl
    );
    if (safeTone === 'warm') {
      opener = `Loved reading about ${startup.name}'s recent ${topHook.kind}: "${topHook.title.slice(0, 65)}" ${marker}.`;
    } else if (safeTone === 'research') {
      opener = `I've been following ${startup.name} (${whatBuild?.text || startup.sector}) — specifically your recent ${topHook.kind} on ${topHook.publishedAt} ${marker}.`;
    } else {
      opener = `Saw ${startup.name}'s recent ${topHook.kind} ("${topHook.title.slice(0, 60)}") ${marker}.`;
    }
  } else if (topPast) {
    const marker = addFootnote(
      'FOUNDER BACKGROUND',
      `${founder.name} previously worked at ${topPast.text}`,
      topPast.sourceUrl
    );
    opener = `I've been following ${startup.name} (${whatBuild?.text || startup.sector}) and noticed your engineering path from ${topPast.text} ${marker}.`;
  } else if (topEdu) {
    const marker = addFootnote(
      'EDUCATION',
      `${founder.name} studied at ${topEdu.text}`,
      topEdu.sourceUrl
    );
    opener = `As an engineering student following ${startup.name} (${whatBuild?.text || startup.sector}), your journey from ${topEdu.text} ${marker} stood out.`;
  } else {
    const marker = addFootnote(
      'COMPANY FACT',
      whatBuild?.text || startup.name,
      whatBuild?.sourceUrl || startup.discoveredFrom
    );
    opener = `I've been studying what you're building at ${startup.name} — ${whatBuild?.text || startup.sector} ${marker}.`;
  }

  // 2. Company/hiring tie-in
  let tieIn = '';
  if (startup?.entryLevelFriendly?.flag && startup.entryLevelFriendly.evidence) {
    const marker = addFootnote(
      'ENTRY-LEVEL ROLE',
      startup.entryLevelFriendly.evidence.text,
      startup.entryLevelFriendly.evidence.sourceUrl
    );
    tieIn = ` Noticed you're open to early-career engineers ${marker}.`;
  } else if ((startup?.stackSignals || []).length > 0) {
    const sig = startup.stackSignals[0];
    const marker = addFootnote('STACK SIGNAL', sig.text, sig.sourceUrl);
    tieIn = ` Saw your team works with ${sig.text.replace(/^Hires for |^Uses or hires for /i, '')} ${marker}.`;
  }

  // 3. Candidate's top Spike
  const pinnedSpike =
    (profile?.spikes || []).find((s) => s.pinned !== false)?.text ||
    profile?.whatBuiltProudOf ||
    `Final-year engineering student at ${profile?.college || 'university'} shipping ${(profile?.skills || []).slice(0, 3).join(', ') || 'full-stack'} systems.`;

  const spikeLine =
    safeTone === 'builder'
      ? `Most recently, I shipped this: ${pinnedSpike}`
      : `Quick proof of work: ${pinnedSpike}`;

  // 4. Clear Ask
  const roleLabel = profile?.lookingForRole || 'an engineering internship / new-grad role';
  const askLine =
    safeTone === 'warm'
      ? `Would you be open to a 10-minute chat this week about how I could contribute to ${startup.name} in ${roleLabel}?`
      : `Open to a 10-minute chat this week on ${roleLabel} at ${startup.name}?`;

  const sig = profile?.signature || `Best,\n${profile?.name || 'Candidate'}`;

  const subject =
    safeTone === 'builder'
      ? `${startup.name} × ${profile?.name || 'Engineer'} (proof of work)`
      : safeTone === 'research'
        ? `Note on ${startup.name}'s ${topHook ? topHook.kind : startup.sector} work`
        : `Quick question re: ${startup.name}`;

  const body = `Hi ${firstName},\n\n${opener}${tieIn}\n\n${spikeLine}\n\n${askLine}\n\n${sig}`;

  return {
    tone: safeTone,
    subject,
    body,
    footnotes,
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
