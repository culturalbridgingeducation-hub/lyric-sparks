import type { Prompt } from "../types";
import allPrompts from "../content/prompts.json";
import { dayNumber } from "./days";

export const PROMPTS = allPrompts as Prompt[];

/** Positive modulo, so days before launch still map into the list. */
function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function promptForDay(day: number, prompts: Prompt[] = PROMPTS): Prompt {
  return prompts[mod(day, prompts.length)];
}

export function promptForDate(now: Date, prompts: Prompt[] = PROMPTS, launch?: string): Prompt {
  return promptForDay(dayNumber(now, launch), prompts);
}

export function promptById(id: string | undefined): Prompt | undefined {
  return id ? PROMPTS.find((p) => p.id === id) : undefined;
}
