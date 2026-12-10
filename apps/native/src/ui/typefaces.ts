import * as Font from "expo-font";
import { storage } from "../platform/storage";

/**
 * The typeface being judged against Untitled Sans, picked on You → Kit →
 * Typeface: GT Standard, the last of 26 tried (owner, 2026-12-10). Its files
 * are in `assets/fonts/trial`, named `GTStandard-<weight>.otf`. They are a
 * foundry's trial cuts, so the folder is kept out of git: a build made
 * without them offers Untitled alone. The pick is read once as the app
 * starts (`ui/fonts.ts`), so picking another restarts the app.
 */
const folder = require.context("../../assets/fonts/trial", false, /\.otf$/);
const files = new Map<string, number>(folder.keys().map((key) => [key.replace(/^\.\//, "").replace(/\.otf$/, ""), folder(key) as number]));

export interface Typeface {
  id: string;
  name: string;
  detail: string;
  /** The names its two files load under; `medium` is every heading. */
  regular: string;
  medium: string;
}

// Its Medium is lighter than Untitled's, so it is offered with Semibold
// headings as well: the kit tells a heading from its line by weight alone.
const KNOWN: Typeface[] = [
  { id: "GTStandard", name: "GT Standard", detail: "Grilli Type, Medium headings", regular: "GTStandard-Regular", medium: "GTStandard-Medium" },
  { id: "GTStandardSemibold", name: "GT Standard", detail: "Grilli Type, Semibold headings", regular: "GTStandard-Regular", medium: "GTStandard-Semibold" },
];

/** The trial typefaces this build carries. */
export const TYPEFACES: Typeface[] = KNOWN.filter((typeface) => files.has(typeface.regular) && files.has(typeface.medium));

const KEY = "kit-typeface";
const kept = storage.getString(KEY);
const picked = TYPEFACES.find((typeface) => typeface.id === kept);

/** The typeface the app started in; none is Untitled Sans. */
export function pickedTypeface(): Typeface | undefined {
  return picked;
}

/** Keeps a pick for the next start; nothing on screen changes until then. */
export function keepTypeface(id: string | undefined) {
  if (id === undefined) storage.remove(KEY);
  else storage.set(KEY, id);
}

/** What `Font.loadAsync` takes to load these. */
export function typefaceSources(typefaces: Typeface[]): Record<string, number> {
  return Object.fromEntries(typefaces.flatMap(({ regular, medium }) => [[regular, files.get(regular)!], [medium, files.get(medium)!]]));
}

let all: Promise<void> | undefined;
/** Loads every trial typeface, for a list that draws each in itself. */
export function loadTypefaces(): Promise<void> {
  all ??= Font.loadAsync(typefaceSources(TYPEFACES)).catch(() => { all = undefined; });
  return all;
}
