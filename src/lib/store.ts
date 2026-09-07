import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { CUSTOMERS, TECHS } from "./apex/client-pack";
import { PROMPT_V11 } from "./apex/prompt-v11";
import { PERSONAS } from "./evals/personas";
import type { PromptVersion, StoreData } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

const EMPTY_STORE: StoreData = {
  customers: [],
  techs: [],
  jobs: [],
  calls: [],
  prompts: [],
  webhooks: [],
  personas: [],
};

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function seedReferenceData(store: StoreData): StoreData {
  const prompts =
    store.prompts.length > 0
      ? store.prompts
      : [{ ...PROMPT_V11, active: true }];

  return {
    ...store,
    customers: CUSTOMERS.map((customer) => ({ ...customer })),
    techs: TECHS.map((tech) => ({ ...tech })),
    personas: PERSONAS.map((persona) => structuredClone(persona)),
    prompts,
    jobs: store.jobs ?? [],
    calls: store.calls ?? [],
    webhooks: store.webhooks ?? [],
  };
}

async function readFileStore(): Promise<StoreData> {
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return seedReferenceData({ ...EMPTY_STORE, ...parsed });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw error;
    const seeded = seedReferenceData({ ...EMPTY_STORE });
    await writeFile(STORE_PATH, `${JSON.stringify(seeded, null, 2)}\n`, "utf8");
    await mirrorCollections(seeded);
    return seeded;
  }
}

async function persist(store: StoreData): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(STORE_PATH, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  await mirrorCollections(store);
}

async function mirrorCollections(store: StoreData): Promise<void> {
  const files: Array<[keyof StoreData, unknown]> = [
    ["customers", store.customers],
    ["techs", store.techs],
    ["jobs", store.jobs],
    ["calls", store.calls],
    ["prompts", store.prompts],
    ["webhooks", store.webhooks],
    ["personas", store.personas],
  ];
  await Promise.all(
    files.map(([name, value]) =>
      writeFile(
        path.join(DATA_DIR, `${name}.json`),
        `${JSON.stringify(value, null, 2)}\n`,
        "utf8",
      ),
    ),
  );
}

export async function readStore(): Promise<StoreData> {
  return enqueue(() => readFileStore());
}

export async function updateStore(
  mutator: (store: StoreData) => StoreData | Promise<StoreData>,
): Promise<StoreData> {
  return enqueue(async () => {
    const current = await readFileStore();
    const next = await mutator(current);
    await persist(next);
    return next;
  });
}

export async function getActivePrompt() {
  const store = await readStore();
  return store.prompts.find((prompt) => prompt.active) ?? store.prompts[0] ?? PROMPT_V11;
}

export async function listPrompts() {
  const store = await readStore();
  return [...store.prompts].sort((a, b) => a.version - b.version);
}

export async function activatePromptVersion(version: number) {
  const store = await updateStore((current) => {
    if (!current.prompts.some((prompt) => prompt.version === version)) {
      return current;
    }
    return {
      ...current,
      prompts: current.prompts.map((prompt) => ({
        ...prompt,
        active: prompt.version === version,
      })),
    };
  });
  const active = store.prompts.find((prompt) => prompt.version === version);
  if (!active) {
    throw new Error(`No prompt v${version}`);
  }
  return store;
}

export async function upsertPrompt(next: PromptVersion) {
  return updateStore((current) => {
    const others = current.prompts.filter(
      (prompt) => prompt.version !== next.version && prompt.id !== next.id,
    );
    const prompts = [...others, next].sort((a, b) => a.version - b.version);
    return {
      ...current,
      prompts: next.active
        ? prompts.map((prompt) => ({
            ...prompt,
            active: prompt.version === next.version,
          }))
        : prompts,
    };
  });
}

export function dataDir(): string {
  return DATA_DIR;
}
