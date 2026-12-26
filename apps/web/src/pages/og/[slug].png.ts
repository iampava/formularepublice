// Pictures for shared links: the form's first page on blue. No text, so no fonts are needed to build them.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIRoute, InferGetStaticPropsType } from 'astro';
import sharp from 'sharp';
import { catalog } from '@formulare/forms';

const forms = join(process.cwd(), '../../packages/forms/forms');
const [width, height] = [1200, 630];
const home = 'child-raising-allowance';

export const getStaticPaths = () => [
  { params: { slug: 'index' }, props: { id: home } },
  ...catalog.map((f) => ({ params: { slug: f.slug }, props: { id: f.id } })),
];

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props }) => {
  const page = await sharp(await readFile(join(forms, props.id, 'preview.webp'))).resize({ width: 760 }).png().toBuffer();
  const paper = await sharp(page).rotate(-3, { background: '#0000' }).png().toBuffer();
  const { width: w = 0, height: h = 0 } = await sharp(paper).metadata();
  const top = 70;
  const visible = await sharp(paper).extract({ left: 0, top: 0, width: w, height: Math.min(h, height - top) }).toBuffer();
  const image = await sharp({ create: { width, height, channels: 3, background: '#2742e8' } })
    .composite([{ input: visible, left: Math.round((width - w) / 2), top }])
    .png({ palette: true }).toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } });
};
