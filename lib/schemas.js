import { z } from 'zod';

/**
 * @typedef {Object} Fact
 * @property {string} text
 * @property {string} sourceUrl
 * @property {'high'|'medium'} confidence
 * @property {string} [firstSeenAt]
 * @property {string} [lastSeenAt]
 * @property {string} [verifiedAt]
 * @property {string} [runId]
 * @property {'active'|'conflict'|'stale'} [status]
 */
export const FactSchema = z.object({
  text: z.string().min(2).max(400),
  sourceUrl: z.string().url(),
  confidence: z.enum(['high', 'medium']),
  firstSeenAt: z.string().optional(),
  lastSeenAt: z.string().optional(),
  verifiedAt: z.string().optional(),
  runId: z.string().optional(),
  status: z.enum(['active', 'conflict', 'stale']).optional(),
});

/**
 * @typedef {Object} PublicHook
 * @property {string} title
 * @property {string} summary
 * @property {string} sourceUrl
 * @property {string} publishedAt
 * @property {'talk'|'post'|'launch'|'podcast'|'funding'|'press'|'blog'} kind
 */
export const HookSchema = z.object({
  title: z.string().min(2).max(200),
  summary: z.string().min(5).max(300),
  sourceUrl: z.string().url(),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(['talk', 'post', 'launch', 'podcast', 'funding', 'press', 'blog']),
});

export const HiringRoleSchema = z.object({
  title: z.string().min(2).max(160),
  url: z.string().url(),
  isInternFriendly: z.boolean(),
});

export const SectorEnum = z.enum([
  'AI',
  'Devtools',
  'Fintech',
  'B2B SaaS',
  'Consumer',
  'Health',
  'Climate',
  'Hiring/Edtech',
]);

export const StageEnum = z.enum([
  'Bootstrapped',
  'Pre-seed',
  'Seed',
  'Series A',
  'Series B',
  'Series C+',
  'Growth',
]);

export const CityEnum = z.enum([
  'Bengaluru',
  'Delhi-NCR',
  'Mumbai',
  'Hyderabad',
  'Pune',
  'Chennai',
]);

const StableIdSchema = z.string().regex(/^[a-z0-9.:-]+$/);

export const StartupSchema = z.object({
  id: StableIdSchema,
  name: z.string().min(1).max(120),
  domain: z.string().min(3).max(120),
  website: z.string().url(),
  whatTheyBuild: FactSchema,
  sector: SectorEnum,
  stage: StageEnum,
  city: CityEnum,
  lastFunding: FactSchema.optional(),
  teamSizeBand: FactSchema.optional(),
  stackSignals: z.array(FactSchema).default([]),
  hiringSignal: z.object({
    isHiring: z.boolean(),
    careersUrl: z.string().url().optional(),
    roles: z.array(HiringRoleSchema).default([]),
    sourceUrl: z.string().url().optional(),
  }),
  entryLevelFriendly: z.object({
    flag: z.boolean(),
    evidence: FactSchema.optional(),
  }),
  founderIds: z.array(StableIdSchema).min(1),
  discoveredFrom: z.string().url(),
  firstSeenAt: z.string().optional(),
  lastSeenAt: z.string().optional(),
  verifiedAt: z.string().optional(),
  runId: z.string().optional(),
  active: z.boolean().optional(),
});

export const FounderSchema = z.object({
  id: StableIdSchema,
  startupId: StableIdSchema,
  name: z.string().min(2).max(120),
  role: z.string().min(2).max(120),
  education: z.array(FactSchema).default([]),
  pastCompanies: z.array(FactSchema).default([]),
  priorExits: z.array(FactSchema).default([]),
  bioFacts: z.array(FactSchema).default([]),
  publicHooks: z.array(HookSchema).default([]),
  contactChannels: z.object({
    officialContactUrl: z.string().url().optional(),
    careersUrl: z.string().url().optional(),
    xHandle: z.string().optional(),
    xUrl: z.string().url().optional(),
    githubUrl: z.string().url().optional(),
  }),
  firstSeenAt: z.string().optional(),
  lastSeenAt: z.string().optional(),
  verifiedAt: z.string().optional(),
  runId: z.string().optional(),
  active: z.boolean().optional(),
});

export const CandidateSchema = z.object({
  id: StableIdSchema,
  name: z.string().min(1),
  domain: z.string().min(3),
  website: z.string().url(),
  sector: z.string().min(1),
  city: z.string().min(1),
  sourceUrl: z.string().url(),
  sourceType: z.string().min(1),
  status: z.enum(['shortlisted', 'rejected', 'pool']),
  rejectReason: z.string().optional(),
});

export const PublicEmailSchema = z.object({
  domain: z.string().min(3),
  maskedEmail: z.string().min(3),
  type: z.enum(['personal', 'role']).default('personal'),
  patternHint: z.enum([
    'first',
    'first.last',
    'flast',
    'f.last',
    'firstl',
    'first_last',
    'last',
    'generic',
  ]),
  pageType: z.string().default('home'),
  roleOrContext: z.string().min(2),
  personName: z.string().optional(),
  personRole: z.string().optional(),
  sourceUrl: z.string().url(),
});

export const EmailTierEnum = z.enum([
  'T1_published_official',
  'T2_handshake_accepted',
  'T3_pattern_from_2plus',
  'T4_pattern_from_1',
  'T5_prior_guess',
]);

export const EmailOutcomeEnum = z.enum([
  'confirmed',
  'likely',
  'handshake_accepted',
  'catch_all_unverifiable',
  'rejected',
  'unknown',
]);

export const EvidenceLevelEnum = z.enum([
  'confirmed_public',
  'pattern_inferred',
  'smtp_accepted_non_catchall',
  'api_verified',
  'guess',
]);

export const ThirdPartySchema = z.object({
  provider: z.enum(['hunter', 'prospeo']),
  status: z.string(),
  maskedAddress: z.string().nullable().optional(),
  confidence: z.number().min(0).max(100).nullable().optional(),
  sources: z.array(z.string()).default([]),
  checkedAt: z.string(),
  credits: z.number().int().min(0).default(0),
});

export const EmailBenchmarkEntrySchema = z.object({
  founderId: z.string().min(1),
  startupId: z.string().min(1),
  domain: z.string().min(3),
  maskedEmail: z.string().min(3),
  bestPattern: z.string().min(1),
  tier: EmailTierEnum,
  sure: z.boolean(),
  outcome: EmailOutcomeEnum,
  evidenceLevel: EvidenceLevelEnum,
  evidence: z.array(z.string()).default([]),
  patternSource: z.string().optional(),
  mxProvider: z.string(),
  probeUnreliable: z.boolean().default(false),
  hasMx: z.boolean(),
  hasSpf: z.boolean(),
  hasDmarc: z.boolean(),
  isCatchAll: z.boolean().nullable(),
  smtpStatus: z.enum([
    'accepted',
    'rejected',
    'skipped_port_blocked',
    'skipped_catch_all',
    'skipped_not_probed',
    'greylisted_aborted',
    'error',
  ]),
  checkedAt: z.string(),
  verifiedAt: z.string().optional(),
  reason: z.string(),
  fallbackChannel: z
    .object({
      kind: z.string(),
      label: z.string(),
      target: z.string(),
      sourceUrl: z.string().url().optional(),
    })
    .optional(),
  thirdParty: ThirdPartySchema.optional(),
});
