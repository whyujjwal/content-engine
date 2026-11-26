// Template registry: the one place that says which templates exist, what props each
// takes, how long it runs and where its sound cues fall. Pure (zod only), so both the
// node engine and the Remotion bundle import it.
//
// To add a template: write src/templates/<Name>.tsx, add an entry here, and map the
// id in src/templates/index.ts. Cue moments are matched to sounds in engine/sfx.mjs.
import { z } from 'zod';

export const FPS = 30;

export const FORMATS = {
  vertical: { width: 1080, height: 1920, label: '9:16 Reels, Shorts, TikTok, Stories' },
  portrait: { width: 1080, height: 1350, label: '4:5 Instagram/LinkedIn feed' },
  square: { width: 1080, height: 1080, label: '1:1 feed' },
  landscape: { width: 1920, height: 1080, label: '16:9 YouTube, website, X' },
};

const cta = z.string().max(80).optional().describe('End-card call to action. Defaults to the brand CTA.');
const voiceover = z.string().max(600).optional()
  .describe('Optional narration. Rendered locally with Kokoro (ms tts) and mixed under the music.');
const image = z.string().optional()
  .describe('Library path (brands/<id>/assets/..., media/...) or an http(s) URL.');

// Every template ends on the same end card (logo + CTA), END seconds long.
const END = 2.6;

export const TEMPLATES = {
  hook: {
    name: 'Hook + end card',
    description: 'A punchy line that lands word by word, an optional second line, then the logo and CTA. The workhorse for daily short posts.',
    bestFor: ['daily posts', 'announcements', 'teasers', 'memes in brand voice'],
    schema: z.object({
      hook: z.string().min(1).max(90).describe('The main line. Short: 3-9 words read best. Wrap words in *asterisks* to highlight them in the brand colour.'),
      subhook: z.string().max(90).optional().describe('Second line, revealed after the hook.'),
      cta, voiceover,
    }),
    example: { hook: 'Your next favourite thing just dropped.', subhook: 'Open the app. It is right there.', cta: 'Try it today' },
    duration: (p) => 2.4 + (p.subhook ? 2 : 0) + END + 0.6,
    cues: (p) => {
      const words = p.hook.split(/\s+/).length;
      const c = [{ at: 0.25, moment: 'text-in' }, { at: 0.25 + words * 0.12 + 0.2, moment: 'land' }];
      if (p.subhook) c.push({ at: 2.4, moment: 'slide' });
      c.push({ at: 2.4 + (p.subhook ? 2 : 0), moment: 'logo' });
      return c;
    },
  },

  spotlight: {
    name: 'Item spotlight',
    description: 'Hook line, then a full-bleed hero of one product/feature/item with its name and a line about it, then the end card. Uses a brand item by id or an ad-hoc item.',
    bestFor: ['product of the day', 'menu item', 'feature highlight', 'new arrival'],
    schema: z.object({
      hook: z.string().min(1).max(70),
      itemId: z.string().optional().describe('An item id from the brand pack (get_brand lists them).'),
      item: z.object({ name: z.string().max(60), description: z.string().max(140).optional(), image, tag: z.string().max(24).optional() })
        .optional().describe('Ad-hoc item when it is not in the brand pack.'),
      cta, voiceover,
    }).refine((p) => p.itemId || p.item, { message: 'give itemId or item' }),
    example: { hook: 'Craving something?', itemId: '<item id from the brand>', cta: 'Order now' },
    duration: () => 2.4 + 5 + END + 0.6,
    cues: () => [{ at: 0.25, moment: 'text-in' }, { at: 2.4, moment: 'slide' }, { at: 3.2, moment: 'text-in' }, { at: 7.4, moment: 'logo' }],
  },

  steps: {
    name: 'Steps / list',
    description: 'A title, then 2-5 numbered points that build one by one (how it works, 3 reasons, a checklist), then the end card.',
    bestFor: ['how it works', 'tips', 'reasons why', 'process explainers'],
    schema: z.object({
      title: z.string().min(1).max(60),
      steps: z.array(z.object({ title: z.string().min(1).max(48), body: z.string().max(110).optional() })).min(2).max(5),
      cta, voiceover,
    }),
    example: { title: 'How it works', steps: [{ title: 'Pick', body: 'Choose what you want.' }, { title: 'Pay', body: 'One tap.' }, { title: 'Done', body: 'At your door.' }] },
    duration: (p) => 2 + p.steps.length * 2.2 + 1 + END + 0.6,
    cues: (p) => [
      { at: 0.2, moment: 'text-in' },
      ...p.steps.map((_, i) => ({ at: 2 + i * 2.2, moment: `step-${i + 1}` })),
      { at: 2 + p.steps.length * 2.2 + 1, moment: 'logo' },
    ],
  },

  stat: {
    name: 'Big number',
    description: 'One number counts up and lands, with a label and context line, then the end card. For proof points and milestones.',
    bestFor: ['milestones', 'proof points', 'results', 'social proof'],
    schema: z.object({
      value: z.number().describe('The number to count up to.'),
      decimals: z.number().int().min(0).max(2).optional(),
      prefix: z.string().max(6).optional().describe('e.g. "₹", "$", "+"'),
      suffix: z.string().max(10).optional().describe('e.g. "%", "x", "k", " hrs"'),
      label: z.string().min(1).max(60),
      context: z.string().max(110).optional(),
      cta, voiceover,
    }),
    example: { value: 1200, suffix: '+', label: 'orders this month', context: 'Thank you for making this happen.' },
    duration: (p) => 4.2 + (p.context ? 1.2 : 0) + END + 0.6,
    cues: (p) => [{ at: 0.3, moment: 'count' }, { at: 1.9, moment: 'land' }, { at: 4.2 + (p.context ? 1.2 : 0), moment: 'logo' }],
  },

  quote: {
    name: 'Quote / testimonial',
    description: 'A customer quote or founder line, set large with attribution, then the end card.',
    bestFor: ['testimonials', 'reviews', 'founder notes', 'manifesto lines'],
    schema: z.object({
      quote: z.string().min(1).max(220),
      author: z.string().min(1).max(50),
      role: z.string().max(60).optional(),
      cta, voiceover,
    }),
    example: { quote: 'Honestly the easiest thing I did all week.', author: 'A happy customer', role: 'Verified review' },
    duration: (p) => 2.5 + Math.min(5, p.quote.length / 30) + END + 0.6,
    cues: (p) => [{ at: 0.3, moment: 'text-in' }, { at: 1.6 + Math.min(5, p.quote.length / 30) * 0.6, moment: 'slide' }, { at: 2.5 + Math.min(5, p.quote.length / 30), moment: 'logo' }],
  },
};

export const END_CARD_SECONDS = END;

export function templateInfo() {
  return Object.entries(TEMPLATES).map(([id, t]) => ({
    id, name: t.name, description: t.description, bestFor: t.bestFor, example: t.example,
    props: Object.keys((t.schema._def.schema ?? t.schema).shape),
  }));
}

export function durationSeconds(templateId, props) {
  const t = TEMPLATES[templateId];
  if (!t) throw new Error(`unknown template: ${templateId}`);
  return t.duration(props);
}

/** Where the end card starts, so templates and cues agree. */
export function endCardStart(templateId, props) {
  return durationSeconds(templateId, props) - END - 0.6;
}
