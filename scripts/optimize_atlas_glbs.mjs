import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { meshopt, weld, dedup, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const ATLAS_DIR = path.resolve('public/models/atlas');
const TARGET_HEAVY = new Set(['vascular_lod2.glb', 'muscular_lod2.glb', 'nervous_lod2.glb']);

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  await MeshoptSimplifier.ready;

  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({
      'meshopt.encoder': MeshoptEncoder,
      'meshopt.decoder': MeshoptDecoder,
    });

  const files = fs.readdirSync(ATLAS_DIR).filter((f) => TARGET_HEAVY.has(f));
  console.log(`=== Simplifying ${files.length} Heavy System GLBs to Mobile Budget ===`);

  for (const file of files) {
    const fullPath = path.join(ATLAS_DIR, file);
    const beforeSize = fs.statSync(fullPath).size;
    const doc = await io.read(fullPath);

    await doc.transform(
      dedup(),
      weld({ tolerance: 0.0005 }),
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: file === 'vascular_lod2.glb' ? 0.12 : 0.35,
        error: 0.05,
      }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' })
    );

    await io.write(fullPath, doc);
    const afterSize = fs.statSync(fullPath).size;
    const pct = (((beforeSize - afterSize) / beforeSize) * 100).toFixed(1);
    console.log(
      `  ${file.padEnd(20)} | ${(beforeSize / 1024).toFixed(1).padStart(7)} KB -> ${(afterSize / 1024)
        .toFixed(1)
        .padStart(7)} KB (-${pct}%)`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
