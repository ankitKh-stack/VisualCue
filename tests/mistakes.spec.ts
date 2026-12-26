import { expect, test } from '@playwright/test';
import { buildSite, sampleProject } from './site.ts';

// Each build takes seconds and has its own folder, so run them side by side.
test.describe.configure({ mode: 'parallel' });

const mistakes: { problem: string; fields: Record<string, unknown>; says: RegExp }[] = [
  { problem: 'a missing Status', fields: { status: undefined }, says: /^\s*status: /m },
  { problem: 'a misspelled Status', fields: { status: 'Bilding' }, says: /^\s*status: /m },
  { problem: 'an empty required field', fields: { summary: '' }, says: /^\s*summary: /m },
  { problem: 'an unknown field', fields: { nextStpe: 'Fly it.' }, says: /nextStpe/ },
  {
    problem: 'an unknown field in a Milestone',
    fields: { milestones: [{ name: 'Fly', done: true, dnoe: true }] },
    says: /dnoe/,
  },
  { problem: 'a Building Project without a Next Step', fields: { nextStep: undefined }, says: /^\s*nextStep: /m },
  { problem: 'a Paused Project without a reason', fields: { status: 'Paused' }, says: /^\s*pausedReason: /m },
  { problem: 'no Milestones', fields: { milestones: [] }, says: /^\s*milestones: /m },
  { problem: 'a colour that is not a hex colour', fields: { text: 'white' }, says: /^\s*text: .*hex colour/m },
  // #777777 on white is 4.478 to 1, just under the limit.
  { problem: 'low contrast', fields: { background: '#ffffff', text: '#777777' }, says: /^\s*text: .*4\.47.*4\.5/m },
  {
    problem: 'a picture without a description',
    fields: { picture: { file: 'sample.svg' } },
    says: /picture\.description: /m,
  },
  {
    problem: 'a picture that is not there',
    fields: { picture: { file: 'lost.png', description: 'Lost' } },
    says: /lost\.png/,
  },
  {
    problem: 'a repo that is not owner/name',
    fields: { repo: 'https://github.com/sam-sample/kite' },
    says: /^\s*repo: /m,
  },
  { problem: 'a code link without a repo', fields: { showCodeLink: true }, says: /^\s*showCodeLink: /m },
];

for (const { problem, fields, says } of mistakes) {
  test(`${problem} stops the build and names the file and the problem`, async () => {
    const { ok, output } = await buildSite({
      projects: { good: sampleProject(), 'broken-one': sampleProject(fields) },
    });
    expect(ok).toBe(false);
    expect(output).toContain('broken-one.yaml');
    expect(output).toMatch(says);
  });
}

for (const [where, file, picture] of [
  ['file', 'hidden_kite', 'sample.svg'],
  ['picture', 'broken-one', 'Hidden_Kite.svg'],
]) {
  test(`a ${where} named after a private repo stops the build and names the file and the problem`, async () => {
    const { ok, output } = await buildSite({
      media: { 'Hidden_Kite.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"/>' },
      projects: {
        [file]: sampleProject({ repo: 'sam-sample/Hidden_Kite', picture: { file: picture, description: 'A kite' } }),
      },
    });
    expect(ok).toBe(false);
    expect(output).toContain(`${file}.yaml: `);
    expect(output).toMatch(/private repo/);
  });
}

test('a contrast just above the limit builds', async () => {
  // #767676 on white is 4.54 to 1.
  const { ok, output } = await buildSite({
    projects: { good: sampleProject({ background: '#ffffff', text: '#767676' }) },
  });
  expect(ok, output).toBe(true);
});
