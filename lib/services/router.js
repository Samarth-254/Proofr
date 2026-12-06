/**
 * Contact channel router:
 * - T1_published_official, T2_handshake_accepted, T3_pattern_from_2plus -> direct email channel
 * - T4_pattern_from_1, T5_prior_guess, or unknown -> recommend best verified fallback channel
 *   (published role/careers address > careers/contact form URL > public X handle)
 */

export const SURE_TIERS = new Set(['T1_published_official', 'T2_handshake_accepted']);
export const EMAIL_READY_TIERS = new Set([
  'T1_published_official',
  'T2_handshake_accepted',
  'T3_pattern_from_2plus',
]);

/**
 * @param {Object} params
 * @param {Object} params.founder
 * @param {Object} params.startup
 * @param {Object|null} params.emailEvidence
 * @param {Array<Object>} [params.roleChannels]
 */
export function routeContactChannel({ founder, startup, emailEvidence, roleChannels = [] }) {
  const tier = emailEvidence?.tier || 'T5_prior_guess';
  const sure = SURE_TIERS.has(tier);
  const directEmailAllowed = EMAIL_READY_TIERS.has(tier) && emailEvidence?.outcome !== 'rejected';

  // Pick best fallback channel with explicit sourceUrl
  const domainRoles = roleChannels.filter((r) => r.domain === startup?.domain);
  const preferredRole =
    domainRoles.find((r) => /careers|jobs|talent|hiring/i.test(r.maskedEmail)) ||
    domainRoles.find((r) => /founders|hello|contact|info/i.test(r.maskedEmail)) ||
    domainRoles[0] ||
    null;

  let fallbackChannel = null;
  if (preferredRole) {
    fallbackChannel = {
      kind: 'role_email',
      label: `Role address (${preferredRole.maskedEmail})`,
      target: preferredRole.maskedEmail,
      sourceUrl: preferredRole.sourceUrl,
    };
  } else if (founder?.contactChannels?.careersUrl || startup?.hiringSignal?.careersUrl) {
    const url = founder?.contactChannels?.careersUrl || startup?.hiringSignal?.careersUrl;
    fallbackChannel = {
      kind: 'careers_page',
      label: 'Official Careers / Jobs Board',
      target: url,
      sourceUrl: url,
    };
  } else if (founder?.contactChannels?.xUrl) {
    fallbackChannel = {
      kind: 'social_x',
      label: `Public X (${founder.contactChannels.xHandle || 'profile'})`,
      target: founder.contactChannels.xUrl,
      sourceUrl: founder.contactChannels.xUrl,
    };
  } else {
    fallbackChannel = {
      kind: 'contact_page',
      label: 'Official Company Website',
      target: founder?.contactChannels?.officialContactUrl || startup?.website,
      sourceUrl: founder?.contactChannels?.officialContactUrl || startup?.website,
    };
  }

  return {
    tier,
    sure,
    directEmailAllowed,
    mode: directEmailAllowed ? 'direct_email' : 'fallback_channel',
    primaryMaskedEmail: emailEvidence?.maskedEmail || null,
    fallbackChannel,
  };
}
