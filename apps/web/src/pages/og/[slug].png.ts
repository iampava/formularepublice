// Pictures for shared links: the form's first page on blue. No text, so no fonts are needed to build them.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIRoute, InferGetStaticPropsType } from 'astro';
import sharp from 'sharp';
import { catalog } from '@formulare/forms';

const formsFolder = join(process.cwd(), '../../packages/forms/forms');
const [width, height] = [1200, 630];
const homeFormId = 'child-raising-allowance';

export const getStaticPaths = () => [
  { params: { slug: 'index' }, props: { id: homeFormId } },
  ...catalog.map((entry) => ({ params: { slug: entry.slug }, props: { id: entry.id } })),
];

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props }) => {
  const pageImage = await sharp(await readFile(join(formsFolder, props.id, 'preview.webp'))).resize({ width: 760 }).png().toBuffer();
  const paperImage = await sharp(pageImage).rotate(-3, { background: '#0000' }).png().toBuffer();
  const { width: paperWidth = 0, height: paperHeight = 0 } = await sharp(paperImage).metadata();
  const paperTop = 70;
  const visiblePaper = await sharp(paperImage).extract({ left: 0, top: 0, width: paperWidth, height: Math.min(paperHeight, height - paperTop) }).toBuffer();
  const ogImage = await sharp({ create: { width, height, channels: 3, background: '#2742e8' } })
    .composite([{ input: visiblePaper, left: Math.round((width - paperWidth) / 2), top: paperTop }])
    .png({ palette: true }).toBuffer();
  return new Response(new Uint8Array(ogImage), { headers: { 'Content-Type': 'image/png' } });
};
