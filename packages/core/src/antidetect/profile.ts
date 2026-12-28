/**
 * An antidetect space's sign-ins (ARCHITECTURE.md §9, *Identidad*). Its profile's name is what makes a space antidetect:
 * every page in that session is one of its, whatever shows it (a tab, Peek, a mini window), so none is missed, and it
 * stays one wherever the space goes (saved, synced). Never anyone else's sign-ins: such a space can't come to share
 * them, nor another space take its (reducer.ts).
 */
export const antidetectProfileId = (id: string): string => `anti-${id}`;
export const isAntidetectProfile = (profileId: string): boolean => profileId.startsWith('anti-');
