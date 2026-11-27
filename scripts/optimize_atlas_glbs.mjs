import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { meshopt, weld, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const ATLAS_DIR = path.resolve('public/models/atlas');

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({
      'meshopt.encoder': MeshoptEncoder,
      'meshopt.decoder': MeshoptDecoder,
    });

  const files = fs.readdirSync(ATLAS_DIR).filter((f) => f.endsWith('.glb'));
  console.log(`=== Optimizing ${files.length} Atlas GLBs with Meshopt ===`);

  let totalBefore = 0;
  let totalAfter = 0;

  for (const file of files) {
    const fullPath = path.join(ATLAS_DIR, file);
    const beforeSize = fs.statSync(fullPath).size;
    totalBefore += beforeSize;

    const doc = await io.read(fullPath);
    await doc.transform(
      dedup(),
      weld({ tolerance: 0.0001 }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' })
    );
    await io.write(fullPath, doc);

    const afterSize = fs.statSync(fullPath).size;
    totalAfter += afterSize;
    const pct = (((beforeSize - afterSize) / beforeSize) * 100).toFixed(1);
    console.log(
      `  ${file.padEnd(20)} | ${(beforeSize / 1024).toFixed(1).padStart(7)} KB -> ${(afterSize / 1024)
        .toFixed(1)
        .padStart(7)} KB (-${pct}%)`
    );
  }

  console.log(
    `=== Total: ${(totalBefore / 1024 / 1024).toFixed(2)} MB -> ${(totalAfter / 1024 / 1024).toFixed(
      2
    )} MB ===`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
