import { Button, ControlGroup, Host, Image, Label, Menu, RNHostView, Section, Toggle } from "@expo/ui/swift-ui";
import { accessibilityLabel, controlSize, menuActionDismissBehavior } from "@expo/ui/swift-ui/modifiers";
import { Icon as RouterIcon, Label as RouterLabel, Link } from "expo-router";
import * as Updates from "expo-updates";
import { useState, type ReactNode } from "react";
import { View } from "react-native";

/** The build before the menu icons (TestFlight 1.3.4) has no `menu-*`
 * images, so its menus keep their words and no icons until it's replaced. */
const BUILD_WITHOUT_ICONS = "54e998eaf68938f6142e50cf6b1ec7c2be997c89";
export const menuIconsAvailable = Updates.runtimeVersion !== BUILD_WITHOUT_ICONS;

/**
 * Phosphor icons for iOS's own menus (owner, 2026-10-16, Paper "Menus ·
 * Oct 16"). They're template images in the app's asset catalog
 * (`ios/Pinkslip/Images.xcassets/menu-*`, drawn at the kit's line), so iOS
 * tints them like its own and they follow dark mode. A new one needs a
 * native build.
 */
export type MenuGlyph =
  | "save" | "saved" | "applied" | "undo" | "read" | "unread" | "hide" | "block"
  | "email" | "tailor" | "company" | "report" | "move" | "remove" | "date" | "open" | "share" | "bot"
  | "preview" | "password" | "delete";

/** The asset catalog name for a menu icon. */
export const menuAsset = (glyph: MenuGlyph) => `menu-${glyph}`;

/** Icons added after a build went out: older builds show iOS's nearest
 * symbol until they're replaced. */
const LATER_GLYPHS: Partial<Record<MenuGlyph, { since: number[]; symbol: string }>> = {
  preview: { since: [1, 3, 9], symbol: "eye" },
  password: { since: [1, 4, 4], symbol: "lock" },
  delete: { since: [1, 4, 4], symbol: "trash" },
};

const runtimeParts = (Updates.runtimeVersion ?? "").split(".").map(Number);
function inThisBuild(glyph: MenuGlyph): boolean {
  const later = LATER_GLYPHS[glyph];
  if (!later || runtimeParts.some(Number.isNaN)) return true;
  for (let index = 0; index < later.since.length; index += 1) {
    const have = runtimeParts[index] ?? 0;
    if (have !== later.since[index]) return have > later.since[index]!;
  }
  return true;
}

function GlyphImage({ glyph }: { glyph: MenuGlyph }) {
  // intentional: only for builds older than the image, which can't show it.
  return inThisBuild(glyph) ? <Image assetName={menuAsset(glyph)} /> : <Image systemName={LATER_GLYPHS[glyph]!.symbol as never} />;
}

export interface GlyphMenuItem {
  id: string;
  title: string;
  glyph: MenuGlyph;
  destructive?: boolean;
  /** A choice: iOS ticks it when on (Apply for me ✓ in the Apply caret). */
  on?: boolean;
  onSelect: () => void;
}

/** A choice that's only a word (Swipe actions' None). */
export type WordMenuItem = Omit<GlyphMenuItem, "glyph"> & { glyph?: undefined };

/** A menu's three groups: icons only across the top, then rows, then a last group. */
export interface GlyphMenuSpec {
  top?: GlyphMenuItem[];
  items: (GlyphMenuItem | WordMenuItem)[];
  last?: GlyphMenuItem[];
}

/**
 * The menu a tap opens (the job page's ⋯, M2): `top` is a row of icons
 * without words (Save and Hide), then `items` with an icon each, then `last`
 * in a group of its own (Block). The trigger is the children.
 */
export function GlyphMenu({ top = [], items, last = [], keepOpen = false, fill = false, children }: GlyphMenuSpec & {
  /** Stays open after a choice, for picking several. */
  keepOpen?: boolean;
  /** Stretch to the container's width: a whole row that opens the menu. */
  fill?: boolean;
  children: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  // A stretched trigger is measured first: SwiftUI hosts it at its own size,
  // so it's given the row's width outright, as `Menu`'s fill is.
  const label = <RNHostView matchContents>{fill ? <View style={{ width }}>{children}</View> : <>{children}</>}</RNHostView>;
  const host = (menu: ReactNode) => fill
    ? <View style={{ alignSelf: "stretch" }} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 ? <Host matchContents={{ vertical: true }} style={{ width }} ignoreSafeArea="all">{menu}</Host> : null}
    </View>
    : <Host matchContents ignoreSafeArea="all">{menu}</Host>;
  const button = (item: GlyphMenuItem | WordMenuItem) => item.on !== undefined
    ? <Toggle key={item.id} isOn={item.on} onIsOnChange={() => item.onSelect()}>
      <Label title={item.title} icon={item.glyph ? <GlyphImage glyph={item.glyph} /> : undefined} />
    </Toggle>
    : item.glyph ? <Button key={item.id} role={item.destructive ? "destructive" : undefined} onPress={item.onSelect}>
      <Label title={item.title} icon={<GlyphImage glyph={item.glyph} />} />
    </Button>
    : <Button key={item.id} label={item.title} role={item.destructive ? "destructive" : undefined} onPress={item.onSelect} />;
  if (!menuIconsAvailable) {
    return host(<Menu label={label}>
      {[...top, ...items].map((item) => <Button key={item.id} label={item.title} onPress={item.onSelect} />)}
      {last.length > 0 ? <Section>{last.map((item) => <Button key={item.id} label={item.title} role={item.destructive ? "destructive" : undefined} onPress={item.onSelect} />)}</Section> : null}
    </Menu>);
  }
  // The top row is icons alone; VoiceOver still hears the name.
  const iconButton = (item: GlyphMenuItem) => <Button key={item.id} onPress={item.onSelect} modifiers={[accessibilityLabel(item.title)]}>
    <GlyphImage glyph={item.glyph} />
  </Button>;
  return host(<Menu label={label} modifiers={keepOpen ? [menuActionDismissBehavior("disabled")] : undefined}>
    {top.length > 0 ? <ControlGroup modifiers={[controlSize("small")]}>{top.map(iconButton)}</ControlGroup> : null}
    {items.map(button)}
    {last.length > 0 ? <Section>{last.map(button)}</Section> : null}
  </Menu>);
}

/** An item in a long-press menu (`Link.Menu`, M1) with its icon. A
 * function, not a component: `Link.Menu` keeps only its own item elements. */
export function glyphMenuAction(item: GlyphMenuItem, isOn?: boolean) {
  return <Link.MenuAction key={item.id} destructive={item.destructive} isOn={isOn} onPress={item.onSelect} imageRenderingMode="template">
    {menuIconsAvailable ? <RouterIcon xcasset={menuAsset(item.glyph)} /> : null}
    <RouterLabel>{item.title}</RouterLabel>
  </Link.MenuAction>;
}
