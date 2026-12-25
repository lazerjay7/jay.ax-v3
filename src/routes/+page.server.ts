import { age } from '#lib/server/age.ts';

export const load = () => ({ age: Math.floor(age()) });
