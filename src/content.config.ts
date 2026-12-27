import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { statuses } from './statuses';

const owner = defineCollection({
  loader: glob({ base: './content', pattern: 'owner.yaml' }),
  schema: z.strictObject({
    name: z.string(),
    line: z.string(),
    github: z.url(),
    linkedin: z.url().optional(),
    resume: z.url().optional(),
  }),
});

const text = z.string().trim().min(1);
// An empty optional field counts as left out.
const optionalText = z.string().trim().nullish();
const colour = z
  .string('must be a hex colour in quotes, such as "#0f3d3a"')
  .regex(/^#[0-9a-f]{6}$/i, 'must be a hex colour in quotes, such as "#0f3d3a"');

// Contrast between two hex colours, as WCAG 2 defines it: 1 to 21.
function contrast(a: string, b: string) {
  const [dark, light] = [a, b]
    .map((hex) => {
      const [red, green, blue] = [1, 3, 5].map((start) => {
        const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    })
    .sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const projects = defineCollection({
  loader: glob({ base: './content/projects', pattern: '*.yaml' }),
  schema: z
    .strictObject({
      name: text,
      summary: text,
      problem: text,
      madeWith: text,
      status: z.enum(statuses),
      order: z.number(),
      milestones: z.array(z.strictObject({ name: text, done: z.boolean() })).nullish(),
      nextStep: optionalText,
      pausedReason: optionalText,
      role: optionalText,
      hardestDecision: optionalText,
      background: colour,
      text: colour,
      // A picture or video stored beside the Project file.
      picture: z.strictObject({ file: text, description: text }),
      liveLink: z.url({ protocol: /^https?$/ }).nullish(),
      // Never shown unless showCodeLink is on.
      repo: z
        .string()
        .regex(/^[\w.-]+\/[\w.-]+$/, 'must look like owner/name')
        .nullish(),
      showCodeLink: z.boolean().default(false),
    })
    .superRefine((project, context) => {
      const reject = (field: keyof typeof project, message: string) =>
        context.addIssue({ code: 'custom', path: [field], message });
      if (project.status === 'Building' && !project.nextStep)
        reject('nextStep', 'is required while the Status is Building');
      if (project.status === 'Paused' && !project.pausedReason)
        reject('pausedReason', 'is required while the Status is Paused');
      if (project.status !== 'Idea' && !project.milestones?.length)
        reject('milestones', 'needs at least one, except for an Idea');
      if (project.showCodeLink && !project.repo) reject('showCodeLink', 'needs a repo to link to');
      const ratio = contrast(project.background, project.text);
      if (ratio < 4.5) {
        const shown = Math.floor(ratio * 100) / 100;
        reject('text', `has a contrast of ${shown} to 1 with the background; it must be at least 4.5 to 1`);
      }
    }),
});

export const collections = { owner, projects };
