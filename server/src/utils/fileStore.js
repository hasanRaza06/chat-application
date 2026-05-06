import fs from "fs/promises";
import path from "path";

const dataDir = path.join(process.cwd(), "src", "data");

async function ensureFile(fileName, fallback) {
  const filePath = path.join(dataDir, fileName);

  try {
    await fs.access(filePath);
  } catch {
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(fallback, null, 2));
  }

  return filePath;
}

export async function readCollection(fileName, fallback = []) {
  const filePath = await ensureFile(fileName, fallback);
  const content = await fs.readFile(filePath, "utf-8");
  return JSON.parse(content);
}

export async function writeCollection(fileName, value) {
  const filePath = await ensureFile(fileName, value);
  await fs.writeFile(filePath, JSON.stringify(value, null, 2));
  return value;
}
