import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCvText } from '../lib/services/cv-parser.js';

const FIXTURE_CV_1 = `
Rohan Verma
B.Tech Computer Science, IIT Delhi (2022 - 2026)
https://github.com/rohanverma-dev

EXPERIENCE
Software Engineering Intern, Razorpay (May 2025 - Jul 2025)
- Reduced payment webhook latency by 42% across 12,000+ RPS using Go and PostgreSQL.
- Built an automated idempotency replay CLI in TypeScript for 30+ internal engineers.

PROJECTS
- Shipped VectorLite, an open-source vector index in Rust with 650+ GitHub stars (2025).
Skills: Python, TypeScript, Go, PostgreSQL, Docker, LLM
`;

const FIXTURE_CV_2 = `
Ananya Sharma
B.E. Electronics & Communication, BITS Pilani
Software Intern at Postman (2024)
- Designed a schema diff validator in Node.js used by 500+ developers.
- Led a 4-person team to win HackMIT 2024 fintech track.
Skills: JavaScript, React, Next.js, Node.js, AWS
`;

test('parseCvText extracts structured education, companies, skills, and spikes from Fixture CV 1', () => {
  const res = parseCvText(FIXTURE_CV_1);
  assert.equal(res.name, 'Rohan Verma');
  assert.ok(res.education.includes('IIT Delhi'));
  assert.ok(res.pastCompanies.includes('Razorpay'));
  assert.ok(res.skills.includes('Go'));
  assert.ok(res.skills.includes('PostgreSQL'));
  assert.equal(res.githubUrl, 'https://github.com/rohanverma-dev');
  assert.ok(res.whatWeRead.some((w) => w.field === 'education' && w.snippet.includes('IIT Delhi')));
  assert.ok(res.spikes.length >= 2);
  assert.ok(res.spikes[0].tags.includes('metrics'));
});

test('parseCvText extracts structured fields from Fixture CV 2', () => {
  const res = parseCvText(FIXTURE_CV_2);
  assert.equal(res.name, 'Ananya Sharma');
  assert.ok(res.education.includes('BITS Pilani'));
  assert.ok(res.pastCompanies.includes('Postman'));
  assert.ok(res.skills.includes('Next.js'));
  assert.ok(res.spikes.length >= 2);
});
