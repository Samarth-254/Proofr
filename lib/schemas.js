import { z } from 'zod';

/**
 * @typedef {Object} Fact
 * @property {string} text
 * @property {string} sourceUrl
 * @property {'high'|'medium'} confidence
 */
export const FactSchema = z.object({
  text: z.string().min(3).max(400),
  sourceUrl: z.string().url(),
  confidence: z.enum(['high', 'medium']),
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

/**
 * @typedef {Object} Startup
 * @property {string} id
 * @property {string} name
 * @property {string} domain
 * @property {string} website
 * @property {Fact} whatTheyBuild
 * @property {string} sector
 * @property {string} stage
 * @property {string} city
 * @property {Fact} [lastFunding]
 * @property {Fact} [teamSizeBand]
 * @property {Fact[]} stackSignals
 * @property {{ isHiring: boolean, careersUrl?: string, roles: Array<{ title: string, url: string, isInternFriendly: boolean }>, sourceUrl?: string }} hiringSignal
 * @property {{ flag: boolean, evidence?: Fact }} internFriendly
 * @property {string[]} founderIds
 * @property {string} discoveredFrom
 */
export const StartupSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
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
  founderIds: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1),
  discoveredFrom: z.string().url(),
});

/**
 * @typedef {Object} Founder
 * @property {string} id
 * @property {string} startupId
 * @property {string} name
 * @property {string} role
 * @property {Fact[]} education
 * @property {Fact[]} pastCompanies
 * @property {Fact[]} priorExits
 * @property {Fact[]} bioFacts
 * @property {PublicHook[]} publicHooks
 * @property {{ officialContactUrl?: string, careersUrl?: string, xHandle?: string, xUrl?: string, githubUrl?: string }} contactChannels
 */
export const FounderSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  startupId: z.string().regex(/^[a-z0-9-]+$/),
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
});

export const CandidateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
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
  roleOrContext: z.string().min(2),
  sourceUrl: z.string().url(),
});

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

export const EmailBenchmarkEntrySchema = z.object({
  founderId: z.string().min(1),
  startupId: z.string().min(1),
  domain: z.string().min(3),
  maskedEmail: z.string().min(3),
  bestPattern: z.string().min(1),
  outcome: EmailOutcomeEnum,
  evidenceLevel: EvidenceLevelEnum,
  mxProvider: z.string(),
  hasMx: z.boolean(),
  hasSpf: z.boolean(),
  hasDmarc: z.boolean(),
  isCatchAll: z.boolean().nullable(),
  smtpStatus: z.enum(['accepted', 'rejected', 'skipped_port_blocked', 'skipped_catch_all', 'greylisted_aborted', 'error']),
  checkedAt: z.string(),
  reason: z.string(),
});
