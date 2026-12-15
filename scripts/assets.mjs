import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
mkdirSync("target", { recursive: true });
const compressed = gzipSync(readFileSync("data/research.json"), { level: 9 });
writeFileSync("target/evidence.bin", compressed);
