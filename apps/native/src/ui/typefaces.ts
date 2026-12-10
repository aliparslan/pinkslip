import * as Font from "expo-font";
import { storage } from "../platform/storage";

/**
 * Typefaces being judged against Untitled Sans (owner, 2026-12-10), picked on
 * You → Kit → Typeface. Each is two files in `assets/fonts/trial`, named
 * `<id>-Regular.otf` and `<id>-Medium.otf`. They are foundry trial cuts, so
 * the folder is kept out of git: a build made without them offers Untitled
 * alone. The pick is read once as the app starts (`ui/fonts.ts`), so picking
 * another restarts the app.
 */
const folder = require.context("../../assets/fonts/trial", false, /\.otf$/);
const files = new Map<string, number>(folder.keys().map((key) => [key.replace(/^\.\//, "").replace(/\.otf$/, ""), folder(key) as number]));

const GRILLI = "Grilli Type";
const KNOWN: { id: string; name: string; detail: string; asked?: boolean }[] = [
  { id: "GTStandard", name: "GT Standard", detail: `${GRILLI}, Standard M`, asked: true },
  { id: "GTAmerica", name: "GT America", detail: `${GRILLI}, Standard`, asked: true },
  { id: "Satoshi", name: "Satoshi", detail: "Indian Type Foundry", asked: true },
  { id: "MessinaSans", name: "Messina Sans", detail: "Luzi Type, SemiBold for Medium", asked: true },
  { id: "DieGroteskA", name: "Die Grotesk A", detail: "Klim", asked: true },
  { id: "DieGroteskB", name: "Die Grotesk B", detail: "Klim", asked: true },
  { id: "DieGroteskC", name: "Die Grotesk C", detail: "Klim", asked: true },
  { id: "DieGroteskD", name: "Die Grotesk D", detail: "Klim", asked: true },
  { id: "GTAlpina", name: "GT Alpina", detail: `${GRILLI}, Standard` },
  { id: "GTCanon", name: "GT Canon", detail: `${GRILLI}, Standard M` },
  { id: "GTCinetype", name: "GT Cinetype", detail: `${GRILLI}, Bold for Medium` },
  { id: "GTEesti", name: "GT Eesti", detail: `${GRILLI}, Text` },
  { id: "GTEra", name: "GT Era", detail: `${GRILLI}, Text` },
  { id: "GTFlaire", name: "GT Flaire", detail: `${GRILLI}, Basic` },
  { id: "GTFlexa", name: "GT Flexa", detail: `${GRILLI}, Standard` },
  { id: "GTHaptik", name: "GT Haptik", detail: GRILLI },
  { id: "GTMaru", name: "GT Maru", detail: `${GRILLI}, Standard` },
  { id: "GTMechanik", name: "GT Mechanik", detail: `${GRILLI}, Poly` },
  { id: "GTPantheon", name: "GT Pantheon", detail: `${GRILLI}, Text` },
  { id: "GTPlanar", name: "GT Planar", detail: GRILLI },
  { id: "GTPressura", name: "GT Pressura", detail: `${GRILLI}, Standard` },
  { id: "GTSectra", name: "GT Sectra", detail: `${GRILLI}, Standard` },
  { id: "GTSuper", name: "GT Super", detail: `${GRILLI}, Text` },
  { id: "GTUltra", name: "GT Ultra", detail: `${GRILLI}, Bold for Medium` },
  { id: "GTWalsheim", name: "GT Walsheim", detail: `${GRILLI}, Standard` },
  { id: "GTZirkon", name: "GT Zirkon", detail: GRILLI },
];

export interface Typeface {
  id: string;
  name: string;
  detail: string;
  /** One the owner named, listed ahead of the rest. */
  asked: boolean;
  /** The names its two files load under. */
  regular: string;
  medium: string;
}

/** The trial typefaces this build carries. */
export const TYPEFACES: Typeface[] = KNOWN
  .map(({ asked = false, ...known }) => ({ ...known, asked, regular: `${known.id}-Regular`, medium: `${known.id}-Medium` }))
  .filter((typeface) => files.has(typeface.regular) && files.has(typeface.medium));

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
