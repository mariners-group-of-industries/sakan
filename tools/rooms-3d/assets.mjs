/** Downloads the scans the rooms use (Poly Haven, CC0) into work/assets. Run: node tools/rooms-3d/assets.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const DIR = path.join(import.meta.dirname, 'work', 'assets');
const WOOD = ['teak_veneer', 'sapele_veneer', 'laminate_floor_02', 'herringbone_parquet'];
const TEXTURES = ['rough_linen', 'curly_teddy_natural', 'white_stucco', 'marble_01'];
const MODELS = ['antique_ceramic_vase_01', 'book_encyclopedia_set_01', 'brass_vase_01', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_04', 'food_pears_asian_01', 'jug_01', 'modern_ceiling_lamp_01', 'pachira_aquatica_01', 'potted_plant_04', 'tea_set_01', 'wicker_basket_01', 'wooden_bowl_01'];
const SKIES = ['chinese_garden', 'roof_garden', 'studio_garden'];

async function get(url) {
  const response = await fetch(url, { headers: { 'user-agent': 'asset-list/1.0' } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}
const list = async (id) => (await get(`https://api.polyhaven.com/files/${id}`)).json();
async function save(source, name) {
  const file = path.join(DIR, name);
  if (!file.startsWith(DIR + path.sep)) throw new Error(`Bad path ${name}`);
  if (fs.existsSync(file)) return;
  const bytes = Buffer.from(await (await get(source.url)).arrayBuffer());
  if (createHash('md5').update(bytes).digest('hex') !== source.md5) throw new Error(`Damaged ${name}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}
async function texture(id, size) {
  const files = await list(id);
  for (const [kind, name] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['Rough', 'rough'], ['Displacement', 'disp']]) await save(files[kind][size].jpg, `tex/${id}/${name}.jpg`);
}
async function model(id) {
  const { gltf } = (await list(id)).gltf['1k'];
  await save(gltf, `mod/${id}/${id}.gltf`);
  for (const [name, source] of Object.entries(gltf.include)) await save(source, `mod/${id}/${name}`);
}

for (const id of WOOD) await texture(id, '4k');
for (const id of TEXTURES) await texture(id, '2k');
for (const id of MODELS) await model(id);
for (const id of SKIES) await save((await list(id)).hdri['4k'].hdr, `hdri/${id}.hdr`);
console.log('Done');
