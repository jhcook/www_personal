import { defineCollection, z } from 'astro:content';

const blog = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string(),
    vertical: z
      .enum(['Field Notes & Essays', 'Current Events', 'Random Technical Confrontations'])
      .default('Field Notes & Essays'),
    category: z.string(),
    pubDate: z.string(),
    readTime: z.string(),
    coverImage: z.string().optional(),
    callout: z.string().optional(),
    askPrompt: z.string().optional(),
  }),
});

export const collections = { blog };
