import { z } from 'zod';
const localized = z.object({
  pt: z.string().trim().max(2000),
  en: z.string().trim().max(2000).default(''),
  es: z.string().trim().max(2000).default('')
});
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const image = z.string().max(2048).refine(value => {
  if (!value) return true;
  if (/^\/(?:api\/media|assets)\/[a-zA-Z0-9._/-]+$/.test(value)) return !value.split('/').includes('..');
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
}, 'Imagem inválida.');
const entry = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  type: z.enum(['music', 'dj', 'party']),
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7).transform(days => [...new Set(days)].sort((a,b)=>a-b)),
  title: localized.refine(text => text.pt.length > 0 && text.pt.length <= 120, 'Informe um título (até 120 caracteres).'),
  description: localized,
  start: z.union([time,z.literal('')]),
  end: z.union([time,z.literal('')]),
  imageUrl: image,
  published: z.boolean()
}).refine(e => !e.published || Boolean(e.imageUrl), { message: "Adicione uma foto antes de publicar." }).refine(e => Boolean(e.start) === Boolean(e.end) && (!e.start || e.start !== e.end), {
  message: 'Informe horários de início e fim diferentes, ou deixe ambos vazios.'
});
export const programmingSchema = z.array(entry).max(100).refine(rows => new Set(rows.map(row => row.id)).size === rows.length, 'Identificadores duplicados.');
export function publicProgramming(raw, resolveMedia = url => url) {
  const parsed = programmingSchema.safeParse(raw ?? []);
  if (!parsed.success) return [];
  return parsed.data.filter(e => e.published).map(({ published, imageUrl, ...e }) => ({...e,imageUrl: imageUrl ? resolveMedia(imageUrl) : ''}));
}