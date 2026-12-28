/** The pet each antidetect profile is drawn as, on its own color: how you tell them apart at a glance. No site is told. */
export const PETS = [
  { id: 'cookie', name: 'Cookie' },
  { id: 'lulu', name: 'Lulu' },
  { id: 'odin', name: 'Odín' },
  { id: 'thor', name: 'Thor' },
  { id: 'wiri', name: 'Wiri' },
] as const;
export type PetId = (typeof PETS)[number]['id'];
export const PET_IDS = PETS.map((p) => p.id);

export const isPet = (value: unknown): value is PetId => PETS.some((p) => p.id === value);

/** The one it was given, or, for a profile from before they had one, always the same by its id. */
export function petOf(id: string, about: { pet?: PetId } | undefined): PetId {
  if (about?.pet) return about.pet;
  let sum = 0;
  for (const char of id) sum = (sum * 31 + char.codePointAt(0)!) >>> 0;
  return PETS[sum % PETS.length]!.id;
}

/** At random among those the fewest profiles have, so neighbors are seldom alike. */
export function randomPet(used: readonly PetId[], random: () => number = Math.random): PetId {
  const count = (id: PetId) => used.filter((u) => u === id).length;
  const fewest = Math.min(...PETS.map((p) => count(p.id)));
  const free = PETS.filter((p) => count(p.id) === fewest);
  return free[Math.floor(random() * free.length)]!.id;
}
