import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const owner = defineCollection({
  loader: glob({ base: './content', pattern: 'owner.yaml' }),
  schema: z.object({
    name: z.string(),
    line: z.string(),
    github: z.url(),
    linkedin: z.url().optional(),
    resume: z.url().optional(),
  }),
});

const projects = defineCollection({
  loader: glob({ base: './content/projects', pattern: '*.yaml' }),
  schema: z.object({
    name: z.string(),
    summary: z.string(),
    status: z.enum(['Idea', 'Building', 'Shipped', 'Paused']),
    milestones: z.array(z.object({ name: z.string(), done: z.boolean() })),
  }),
});

export const collections = { owner, projects };
