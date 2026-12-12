// Keeps the tickets in a JSON file.
// - The list is read from disk once and kept in memory; every request works on that list.
// - Writes go one after another (a queue), so two requests never write at the same time.
// - Each write goes to a temporary file first and is then renamed over the real one.
//   A rename is atomic: if the server stops halfway, the old file is still complete.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function createFileRepository(file, createInitial) {
  let tickets = null;
  let reading = null; // the first read, shared by requests that arrive while it runs
  let queue = Promise.resolve();

  async function readFromDisk() {
    try {
      tickets = JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      // Only a missing file means "first run". A broken file is an error: never overwrite data silently.
      if (error.code !== 'ENOENT') throw new Error(`Cannot read ${file}: ${error.message}`);
      await save(createInitial());
    }
  }

  async function load() {
    reading ??= readFromDisk();
    await reading;
    return tickets;
  }

  function save(list) {
    tickets = list;
    const json = JSON.stringify(list, null, 2); // snapshot now, write when it is our turn
    const write = queue.then(() => writeAtomic(file, json));
    queue = write.catch(() => {}); // a failed write must not block the next ones
    return write;
  }

  // Resolves when every pending write has finished (used before the server stops).
  const flush = () => queue;

  return { load, save, flush };
}

let counter = 0;

async function writeAtomic(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${++counter}.tmp`;
  await writeFile(temp, content);
  // On Windows a rename can fail for a moment if another program (an antivirus, an editor)
  // has the file open, so it is retried a few times.
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(temp, file);
    } catch (error) {
      if (attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
}
