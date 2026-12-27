import { expect, test } from '@playwright/test';
import { buildSite, sampleOwner, sampleProject, sampleSvg } from './site.ts';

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
    says: /picture\.file: /,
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

// A private Project's repo name must not get out, and neither the site nor the public build log may show it.
const kite = 'sam-sample/Hidden_Kite';
const drawing = sampleSvg.replace('<rect', '<!-- hidden_kite --><rect');
const leaks: { where: string; content: Parameters<typeof buildSite>[0]; names: string }[] = [
  {
    where: "the Project's own text",
    content: { projects: { closed: sampleProject({ repo: kite, summary: 'It began as HIDDEN_KITE, folded.' }) } },
    names: 'It began as [private repo], folded.',
  },
  {
    where: "another Project's text",
    content: { projects: { closed: sampleProject({ repo: kite }), other: sampleProject({ role: 'Like Hidden_Kite.' }) } },
    names: 'Like [private repo].',
  },
  {
    where: 'a drawing',
    content: {
      projects: { closed: sampleProject({ repo: kite, picture: { file: 'drawing.svg', description: 'A kite' } }) },
      media: { 'drawing.svg': drawing },
    },
    names: 'drawing.',
  },
  {
    where: 'a very small video',
    content: {
      projects: {
        closed: sampleProject({ repo: kite, picture: { file: 'small.mp4', description: 'A kite' } }),
      },
      media: { 'small.mp4': 'title Hidden_Kite' },
    },
    names: 'small.',
  },
  {
    where: "the Project file's name",
    content: { projects: { hidden_kite: sampleProject({ repo: kite }) } },
    names: '[private repo].yaml',
  },
  {
    where: "a picture's name",
    content: {
      projects: { closed: sampleProject({ repo: kite, picture: { file: 'my-Hidden_Kite.svg', description: 'A kite' } }) },
      media: { 'my-Hidden_Kite.svg': sampleSvg },
    },
    names: 'my-[private repo].svg',
  },
  {
    where: 'the name of a picture that no Project uses',
    content: { projects: { closed: sampleProject({ repo: kite }) }, media: { 'old-Hidden_Kite.svg': sampleSvg } },
    names: 'old-[private repo].svg',
  },
  {
    where: 'the name of a picture that is not there',
    content: {
      projects: { closed: sampleProject({ repo: kite, picture: { file: 'Hidden_Kite.png', description: 'A kite' } }) },
    },
    names: 'closed.yaml: picture.file: ',
  },
];

for (const { where, content, names } of leaks) {
  test(`a private repo's name in ${where} stops the build, which says where without printing it`, async () => {
    const { ok, output } = await buildSite({
      ...content,
      projects: { good: sampleProject(), ...content.projects },
    });
    expect(ok).toBe(false);
    expect(output).toContain(names);
    expect(output).not.toMatch(/hidden_kite/i);
  });
}

test('a Project file that is not valid YAML stops the build without printing its lines', async () => {
  const { ok, output } = await buildSite({
    projects: { good: sampleProject() },
    media: { 'broken-one.yaml': 'name: Kite\nrepo: "sam-sample/Hidden_Kite\nstatus: Idea\n' },
  });
  expect(ok).toBe(false);
  expect(output).toContain('broken-one.yaml');
  expect(output).not.toMatch(/hidden_kite/i);
});

for (const [what, file] of [
  ['a picture that no Project uses', 'spare.png'],
  ['a Project file ending in .yml', 'kite.yml'],
]) {
  test(`${what} stops the build and is named`, async () => {
    const { ok, output } = await buildSite({
      projects: { good: sampleProject() },
      media: { [file]: 'name: Kite' },
    });
    expect(ok).toBe(false);
    expect(output).toMatch(new RegExp(`${file}.*\\.yaml`));
  });
}

test('a file whose name starts with a dot is ignored', async () => {
  const { ok, output } = await buildSite({ projects: { good: sampleProject() }, media: { '.DS_Store': 'x' } });
  expect(ok, output).toBe(true);
});

test('an unknown field about the Owner stops the build and names the file and the field', async () => {
  const { ok, output } = await buildSite({
    projects: { good: sampleProject() },
    owner: { ...sampleOwner, linkdin: 'https://example.com/in/sam' },
  });
  expect(ok).toBe(false);
  expect(output).toContain('owner.yaml');
  expect(output).toContain('linkdin');
});

test('a contrast just above the limit builds', async () => {
  // #767676 on white is 4.54 to 1.
  const { ok, output } = await buildSite({
    projects: { good: sampleProject({ background: '#ffffff', text: '#767676' }) },
  });
  expect(ok, output).toBe(true);
});
