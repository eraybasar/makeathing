// A print as a project Bambu Studio opens as its own: every bed a named plate, every part an object with its name and
// filament. Our own writing of the format; the idea came from mitsuhiko's pi-3d-printing. Browser-safe.
import { strToU8, zipSync } from 'fflate';
import { beds, joined, weld } from './files.js';
import { portrait } from './plate.js';
import { bounds } from './math.js';

const xml = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const meta = (key, value, pad) => `${pad}<metadata key="${key}" value="${xml(value)}"/>\n`;
const NS = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"';
const HEAD = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS} requiredextensions="p">\n`;
/** Bambu Studio reads a project whole only if one of its own versions is named as its maker, and otherwise takes the bare shapes. */
export const READS = '02.00.00.00';
const uuid = (a, b) => `${a.toString(16).padStart(8, '0')}-${b.toString(16).padStart(4, '0')}-4000-8000-000000000000`;

/** The spool a part is printed from: one material in one colour. */
export const spool = (part) => `${part.material} ${part.color.toUpperCase()}`;
/** The beds, one filament to each: every part here has one colour, so nothing is wasted on changing it halfway, and it works without a changer. */
export const plates = (design, printer, options = {}) => beds(design, printer, { ...options, by: spool });
/** The spools those beds take, in order: { material, color }. */
export const spools = (list) => [...new Map(list.map((p) => [spool(p.items[0].part), p.items[0].part])).values()].map((p) => ({ material: p.material, color: p.color.toUpperCase() }));

/**
 * list: beds as `plates` lays them. printer: whose bed they are on. area: that bed as the slicer has it, [x0, y0, x1, y1].
 * settings: the slicer's whole settings, if they are known; without them it keeps the printer and filaments picked there.
 */
export function bambuFile(list, printer, { title = 'Makeathing', area = [0, 0, printer.size[0], printer.size[1]], settings } = {}) {
  const files = {}, used = spools(list), slot = (part) => used.findIndex((s) => s.material === part.material && s.color === part.color.toUpperCase()) + 1;
  const wide = area[2] - area[0], deep = area[3] - area[1], cols = Math.ceil(Math.sqrt(list.length)), things = new Map(), builds = [], count = {};
  for (const { items } of list) for (const i of items) if (!things.has(i.part.id)) {
    // Turned as it prints, with its supports, standing on z = 0 at the middle.
    const mesh = joined([{ mesh: i.part.mesh, matrix: i.matrix }, ...(i.support ? [{ mesh: i.support.mesh, matrix: i.support.matrix }] : [])]), b = bounds(mesh.positions), n = things.size + 1;
    things.set(i.part.id, { n, id: n * 2, part: i.part, held: !!i.support, matrix: i.matrix, mid: [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]], ...weld(mesh) });
  }
  for (const t of things.values()) files[`3D/Objects/object_${t.n}.model`] = strToU8(`${HEAD}<metadata name="BambuStudio:3mfVersion">1</metadata>\n<resources>\n<object id="${t.id - 1}" p:UUID="${uuid(t.id - 1, 1)}" type="model"><mesh><vertices>${t.points.map((v) => `<vertex x="${+(v[0] - t.mid[0]).toFixed(4)}" y="${+(v[1] - t.mid[1]).toFixed(4)}" z="${+(v[2] - t.mid[2]).toFixed(4)}"/>`).join('')}</vertices><triangles>${t.triangles.map((q) => `<triangle v1="${q[0]}" v2="${q[1]}" v3="${q[2]}"/>`).join('')}</triangles></mesh></object>\n</resources>\n<build/>\n</model>`);
  const tables = list.map((p, k) => {
    const x0 = area[0] + 1.2 * wide * (k % cols) + (wide - printer.size[0]) / 2, y0 = area[1] - 1.2 * deep * Math.floor(k / cols) + (deep - printer.size[1]) / 2; // its beds stand in a square, a fifth of a bed apart
    const on = p.items.map((i) => {
      const t = things.get(i.part.id), at = [12, 13].map((m, k) => i.matrix[m] - t.matrix[m] + t.mid[k]), instance = (count[t.id] = (count[t.id] ?? -1) + 1), n = builds.length + 1;
      builds.push(`<item objectid="${t.id}" p:UUID="${uuid(n, 2)}" transform="1 0 0 0 1 0 0 0 1 ${+(x0 + at[0]).toFixed(4)} ${+(y0 + at[1]).toFixed(4)} 0" printable="1"/>`);
      return `    <model_instance>\n${meta('object_id', t.id, '      ')}${meta('instance_id', instance, '      ')}${meta('identify_id', n, '      ')}    </model_instance>\n`;
    });
    files[`Metadata/plate_${k + 1}.png`] = [new Uint8Array(portrait(p.items)), { level: 0 }];
    const { material, color } = p.items[0].part, same = list.filter((q) => spool(q.items[0].part) === spool(p.items[0].part));
    return `  <plate>\n${meta('plater_id', k + 1, '    ')}${meta('plater_name', `${material} ${color.toUpperCase()}${same.length > 1 ? ` (${same.indexOf(p) + 1} of ${same.length})` : ''}`, '    ')}${meta('locked', 'false', '    ')}${meta('thumbnail_file', `Metadata/plate_${k + 1}.png`, '    ')}${on.join('')}  </plate>\n`;
  });
  // What a part asks for by itself: how full it is, and no second set of supports where it brings its own.
  const wants = (t) => `${t.part.infill == null ? '' : meta('sparse_infill_density', `${Math.round(t.part.infill * 100)}%`, '    ') + (t.part.infill === 1 ? meta('sparse_infill_pattern', 'zig-zag', '    ') : '')}${t.held ? meta('enable_support', 0, '    ') : ''}`;
  files['Metadata/model_settings.config'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${[...things.values()].map((t) => `  <object id="${t.id}">\n${meta('name', t.part.label, '    ')}${meta('extruder', slot(t.part), '    ')}${wants(t)}    <part id="${t.id - 1}" subtype="normal_part">\n${meta('name', t.part.label, '      ')}${meta('matrix', '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1', '      ')}    </part>\n  </object>\n`).join('')}${tables.join('')}</config>`);
  files['3D/3dmodel.model'] = strToU8(`${HEAD}<metadata name="Application">BambuStudio-${READS}</metadata>\n<metadata name="BambuStudio:3mfVersion">1</metadata>\n<metadata name="Title">${xml(title)}</metadata>\n<metadata name="Description">Laid out by Makeathing, makeathing.ai</metadata>\n<resources>\n${[...things.values()].map((t) => `<object id="${t.id}" p:UUID="${uuid(t.id, 1)}" type="model"><components><component p:path="/3D/Objects/object_${t.n}.model" objectid="${t.id - 1}" p:UUID="${uuid(t.id, 3)}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/></components></object>`).join('\n')}\n</resources>\n<build p:UUID="${uuid(1, 4)}">\n${builds.join('\n')}\n</build>\n</model>`);
  const link = (target, id, type) => `<Relationship Target="/${target}" Id="${id}" Type="http://schemas.${type}"/>`, links = (list) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.join('')}</Relationships>`), MODEL = 'microsoft.com/3dmanufacturing/2013/01/3dmodel';
  files['3D/_rels/3dmodel.model.rels'] = links([...things.values()].map((t) => link(`3D/Objects/object_${t.n}.model`, `rel${t.n}`, MODEL)));
  files['_rels/.rels'] = links([link('3D/3dmodel.model', 'rel1', MODEL), link('Metadata/plate_1.png', 'rel2', 'openxmlformats.org/package/2006/relationships/metadata/thumbnail')]);
  files['[Content_Types].xml'] = strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="config" ContentType="application/xml"/></Types>');
  if (settings) files['Metadata/project_settings.config'] = strToU8(JSON.stringify(settings, null, 1));
  const first = ['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model']; return zipSync(Object.fromEntries([...first, ...Object.keys(files).filter((f) => !first.includes(f))].map((f) => [f, files[f]])));
}
