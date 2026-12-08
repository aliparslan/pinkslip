import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { storage } from "../platform/storage";
import { useKitTrial } from "./kit-trial";
import { Text } from "./Text";

export interface CompanyLogoProps {
  name: string;
  /** The logo image. Without one, the tile shows the first letter. */
  uri?: string | null;
  /** The brand colour behind the letter when there's no image. */
  color?: string;
  /** 40 in rows, 48 on a page; 32 in a card's list (the review), 28 two
   * to a slot (stacked). */
  size?: "row" | "page" | "card" | "stack";
}

/** What the API said about each logo: true for a full square. */
const known = new Map<string, boolean>();
const asking = new Map<string, Promise<void>>();
/** Answers are kept a week, then asked again: a company can change its logo. */
const KEEP = 7 * 24 * 60 * 60 * 1000;

function remembered(shape: string): { fills: boolean; fresh: boolean } | null {
  const inMemory = known.get(shape);
  if (inMemory !== undefined) return { fills: inMemory, fresh: true };
  try {
    const saved = JSON.parse(storage.getString(`logo-shape:${shape}`) ?? "null") as { fills?: unknown; at?: unknown } | null;
    if (typeof saved?.fills !== "boolean" || typeof saved.at !== "number") return null;
    return { fills: saved.fills, fresh: Date.now() - saved.at < KEEP };
  } catch {
    return null;
  }
}

function ask(shape: string): Promise<void> {
  const pending = asking.get(shape);
  if (pending) return pending;
  // Only a real answer is kept: a miss or an older API asks again later.
  const request = fetch(shape)
    .then((response) => (response.ok ? response.json() as Promise<{ fills?: unknown }> : null))
    .then((body) => {
      if (typeof body?.fills !== "boolean") return;
      known.set(shape, body.fills);
      storage.set(`logo-shape:${shape}`, JSON.stringify({ fills: body.fills, at: Date.now() }));
    })
    .catch(() => undefined)
    .finally(() => asking.delete(shape));
  asking.set(shape, request);
  return request;
}

/** Whether the logo at `uri` is a full square that fills its tile. The API's
 * `/logo/shape` looks (worker/logo-shape.ts) and the phone keeps the answer,
 * so a row draws right away from the second time on. Inset until it knows. */
function useFills(uri: string | null | undefined): boolean {
  const shape = uri?.includes("/logo?") ? uri.replace("/logo?", "/logo/shape?") : null;
  const [fills, setFills] = useState(() => (shape ? remembered(shape)?.fills ?? false : false));
  useEffect(() => {
    if (!shape) return setFills(false);
    const answer = remembered(shape);
    if (answer) setFills(answer.fills);
    if (answer?.fresh) return;
    let live = true;
    void ask(shape).then(() => {
      const fresh = known.get(shape);
      if (live && fresh !== undefined) setFills(fresh);
    });
    return () => { live = false; };
  }, [shape]);
  return fills;
}

/** Every tile has the same faint outline drawn over it, whatever is in it
 * (owner, 2026-12-08), so a dark logo keeps its edge on graphite and a
 * coloured letter tile has the edge its neighbours have.
 * Square logos fill the tile with nothing under them; marks, circles
 * and the letter for a company without a logo sit inset on white (owner,
 * 2026-11-08, Paper "Critic fixes · Nov 8", B). 40pt in rows, 48 on a page;
 * the corner is a quarter of the size (10 and 12). */
export function CompanyLogo({ name, uri, color, size = "row" }: CompanyLogoProps) {
  // Lists reuse rows, and an Image keeps its last picture until the new one
  // loads: keyed by address, a row never shows the previous company's logo.
  styles.useVariants({ size });
  const [failed, setFailed] = useState<string | null>(null);
  const fills = useFills(uri);
  const edge = <View style={styles.outline} pointerEvents="none" />;
  const letter = useKitTrial("letterTile");
  const dark = !useUnistyles().rt.themeName?.startsWith("light");
  if (uri && failed !== uri && fills) {
    // Nothing white under a full square: drawn on white, its clipped edge
    // showed a white rim (owner, 2026-11-08: Chainguard, Stripe, Twilio,
    // Crusoe).
    return <View style={styles.tile} accessibilityElementsHidden>
      <Image key={uri} source={{ uri }} style={styles.filled} resizeMode="cover" onError={() => setFailed(uri)} />
      {edge}
    </View>;
  }
  if (uri && failed !== uri) {
    return <View style={[styles.tile, styles.white]} accessibilityElementsHidden>
      <Image key={uri} source={{ uri }} style={styles.image} resizeMode="contain" onError={() => setFailed(uri)} />
      {edge}
    </View>;
  }
  // The letter tile is being judged (ui/kit-trial.ts): a white tile with a
  // gray letter today, and a coloured tile's letter follows the theme.
  const role = size === "page" ? "title2" : size === "row" ? "body" : "footnote";
  const initial = name.trim().charAt(0).toUpperCase();
  if (letter === "today") {
    return <View style={[styles.tile, color ? { backgroundColor: color } : styles.white]} accessibilityElementsHidden>
      <Text role={role} weight="medium" tone={color ? "bg" : "ink-3"}>{initial}</Text>
      {edge}
    </View>;
  }
  return <View style={[styles.tile, color ? { backgroundColor: color } : letter === "gray" ? styles.gray : styles.white]} accessibilityElementsHidden>
    {/* The tile is white in both themes, so its dark letter is `ink` in light and `bg` in dark. */}
    <Text role={role} weight="medium" tone={color ? "accent-ink" : letter === "gray" || !dark ? "ink" : "bg"}>{initial}</Text>
    {letter === "gray" && !color ? null : edge}
  </View>;
}

const styles = StyleSheet.create((theme) => ({
  tile: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderCurve: "continuous",
    variants: {
      size: {
        row: { width: theme.ui.size.logo, height: theme.ui.size.logo, borderRadius: theme.ui.size.logo / 4 },
        page: { width: theme.ui.size.logoLarge, height: theme.ui.size.logoLarge, borderRadius: theme.ui.size.logoLarge / 4 },
        card: { width: 32, height: 32, borderRadius: 8 },
        stack: { width: 28, height: 28, borderRadius: 7 },
      },
    },
  },
  white: { backgroundColor: theme.ui.color["logo-tile"] },
  gray: { backgroundColor: theme.ui.color.fill },
  image: { width: "80%", height: "80%" },
  filled: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  outline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.ui.color["image-outline"],
    borderCurve: "continuous",
    variants: {
      size: {
        row: { borderRadius: theme.ui.size.logo / 4 },
        page: { borderRadius: theme.ui.size.logoLarge / 4 },
        card: { borderRadius: 8 },
        stack: { borderRadius: 7 },
      },
    },
  },
}));
