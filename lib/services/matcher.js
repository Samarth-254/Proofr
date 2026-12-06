/**
 * Deterministic, explainable founder-to-candidate matcher.
 * Every reason links back to a sourced startup/founder fact.
 */

const EDU_GROUPS = [
  { key: 'iit', re: /\bIIT\b/i, label: 'IIT network' },
  { key: 'bits', re: /\bBITS\b/i, label: 'BITS Pilani network' },
  { key: 'nit', re: /\bNIT\b/i, label: 'NIT network' },
  { key: 'iiit', re: /\bIIIT\b/i, label: 'IIIT network' },
  { key: 'iim', re: /\bIIM\b/i, label: 'IIM network' },
  { key: 'delhi-eng', re: /\b(DTU|NSUT|NSIT|DCE|MAIT|SRCC|Delhi University)\b/i, label: 'Delhi University / NCR alumni' },
];

function tokenize(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Score a founder/startup pair against the candidate's profile.
 * @param {Object} profile
 * @param {Object} startup
 * @param {Object} founder
 * @param {Object|null} emailEvidence
 * @returns {{ score: number, reasons: Array<{ dimension: string, label: string, factText: string, sourceUrl: string, points: number }> }}
 */
export function scoreFounderMatch(profile, startup, founder, emailEvidence = null) {
  const reasons = [];
  let rawScore = 20; // baseline

  const candidateCollege = String(profile?.college || '');
  const candidateCompanies = (profile?.pastCompanies || []).map((c) => c.toLowerCase());
  const candidateSkills = (profile?.skills || []).map((s) => s.toLowerCase());
  const candidateSpikes = (profile?.spikes || [])
    .filter((s) => s.pinned !== false)
    .map((s) => s.text)
    .join(' ');
  const targetSectors = profile?.targetSectors || [];
  const targetCities = profile?.targetCities || [];
  const targetStages = profile?.targetStages || [];

  // 1. Education / Alumni overlap
  if (candidateCollege && (founder.education || []).length > 0) {
    let matchedEdu = false;
    for (const edu of founder.education) {
      if (edu.text.toLowerCase() === candidateCollege.toLowerCase()) {
        rawScore += 18;
        reasons.push({
          dimension: 'alumni',
          label: `Same school (${edu.text})`,
          factText: `${founder.name} studied at ${edu.text}`,
          sourceUrl: edu.sourceUrl,
          points: 18,
        });
        matchedEdu = true;
        break;
      }
    }
    if (!matchedEdu) {
      for (const grp of EDU_GROUPS) {
        if (grp.re.test(candidateCollege)) {
          const hit = founder.education.find((e) => grp.re.test(e.text));
          if (hit) {
            rawScore += 11;
            reasons.push({
              dimension: 'alumni',
              label: `${grp.label}`,
              factText: `${founder.name} (${hit.text})`,
              sourceUrl: hit.sourceUrl,
              points: 11,
            });
            break;
          }
        }
      }
    }
  }

  // 2. Past company overlap
  if (candidateCompanies.length > 0 && (founder.pastCompanies || []).length > 0) {
    for (const pc of founder.pastCompanies) {
      if (candidateCompanies.some((cc) => pc.text.toLowerCase().includes(cc) || cc.includes(pc.text.toLowerCase()))) {
        rawScore += 18;
        reasons.push({
          dimension: 'company',
          label: `Shared ex-${pc.text}`,
          factText: `${founder.name} previously worked at ${pc.text}`,
          sourceUrl: pc.sourceUrl,
          points: 18,
        });
        break;
      }
    }
  }

  // 3. Skills / Stack overlap
  const stackText = (startup.stackSignals || []).map((s) => s.text).join(' ').toLowerCase();
  const matchedSkills = candidateSkills.filter((sk) => stackText.includes(sk));
  if (matchedSkills.length > 0) {
    const pts = Math.min(16, matchedSkills.length * 5);
    rawScore += pts;
    const firstSignal = startup.stackSignals[0];
    reasons.push({
      dimension: 'stack',
      label: `Stack match (${matchedSkills.slice(0, 3).join(', ')})`,
      factText: firstSignal?.text || `Matches ${matchedSkills.join(', ')}`,
      sourceUrl: firstSignal?.sourceUrl || startup.discoveredFrom,
      points: pts,
    });
  }

  // 4. Spikes keyword overlap with product/hooks
  if (candidateSpikes) {
    const spikeTokens = new Set(tokenize(candidateSpikes));
    const productTokens = tokenize(
      `${startup.whatTheyBuild?.text || ''} ${(founder.publicHooks || []).map((h) => h.title).join(' ')}`
    );
    const overlap = [...new Set(productTokens.filter((t) => t.length >= 4 && spikeTokens.has(t)))];
    if (overlap.length > 0) {
      const pts = Math.min(12, overlap.length * 4);
      rawScore += pts;
      reasons.push({
        dimension: 'spikes',
        label: `Spike overlap (${overlap.slice(0, 2).join(', ')})`,
        factText: startup.whatTheyBuild?.text || startup.name,
        sourceUrl: startup.whatTheyBuild?.sourceUrl || startup.discoveredFrom,
        points: pts,
      });
    }
  }

  // 5. Sector, City, Stage preference
  if (targetSectors.includes(startup.sector)) {
    rawScore += 10;
    reasons.push({
      dimension: 'sector',
      label: `Target sector: ${startup.sector}`,
      factText: startup.whatTheyBuild?.text || `${startup.name} operates in ${startup.sector}`,
      sourceUrl: startup.whatTheyBuild?.sourceUrl || startup.discoveredFrom,
      points: 10,
    });
  }
  if (targetCities.includes(startup.city)) {
    rawScore += 6;
  }
  if (targetStages.includes(startup.stage)) {
    rawScore += 4;
  }

  // 6. Hiring & Entry-level bonus
  if (startup.entryLevelFriendly?.flag) {
    rawScore += 10;
    reasons.push({
      dimension: 'entry-level',
      label: 'Entry-level / intern friendly',
      factText: startup.entryLevelFriendly.evidence?.text || 'Open entry-level engineering role',
      sourceUrl: startup.entryLevelFriendly.evidence?.sourceUrl || startup.discoveredFrom,
      points: 10,
    });
  } else if (startup.hiringSignal?.isHiring) {
    rawScore += 5;
    reasons.push({
      dimension: 'hiring',
      label: 'Actively hiring',
      factText: startup.hiringSignal.roles[0]?.title || 'Active job postings on file',
      sourceUrl: startup.hiringSignal.sourceUrl || startup.discoveredFrom,
      points: 5,
    });
  }

  // 7. Recent dated public hook bonus
  if ((founder.publicHooks || []).length > 0) {
    const h = founder.publicHooks[0];
    rawScore += 8;
    reasons.push({
      dimension: 'hook',
      label: `Recent ${h.kind} (${h.publishedAt})`,
      factText: h.title,
      sourceUrl: h.sourceUrl,
      points: 8,
    });
  }

  // 8. Email deliverability confidence slight tie-breaker
  if (emailEvidence?.outcome === 'confirmed' || emailEvidence?.outcome === 'likely') {
    rawScore += 4;
  } else if (emailEvidence?.outcome === 'handshake_accepted') {
    rawScore += 2;
  }

  reasons.sort((a, b) => b.points - a.points);
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  return { score, reasons: reasons.slice(0, 4) };
}
