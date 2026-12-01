/** Every key the site has, for the Shortcuts page. List only what works. */
export interface Shortcut {
  action: string;
  keys: readonly string[];
}

export interface ShortcutGroup {
  title: string;
  shortcuts: readonly Shortcut[];
}

export const shortcutGroups: readonly ShortcutGroup[] = [
  { title: "Go to", shortcuts: [
    { action: "Command palette", keys: ["⌘", "K"] },
    { action: "Today", keys: ["G", "D"] },
    { action: "Jobs", keys: ["G", "J"] },
    { action: "Tracker", keys: ["G", "T"] },
    { action: "Companies", keys: ["G", "C"] },
    { action: "Profile", keys: ["G", "P"] },
    { action: "Settings", keys: ["⌘", ","] },
    { action: "Search jobs", keys: ["/"] },
    { action: "Keyboard shortcuts", keys: ["?"] },
  ] },
  { title: "Move and read", shortcuts: [
    { action: "Next job", keys: ["J"] },
    { action: "Previous job", keys: ["K"] },
    { action: "Close the job", keys: ["Esc"] },
    { action: "Open the original posting", keys: ["O"] },
  ] },
  { title: "Organize", shortcuts: [
    { action: "Apply", keys: ["↩"] },
    { action: "Save or unsave", keys: ["S"] },
    { action: "Not interested", keys: ["H"] },
    { action: "Undo not interested", keys: ["Z"] },
  ] },
  { title: "Tracker", shortcuts: [
    { action: "Next application", keys: ["J"] },
    { action: "Previous application", keys: ["K"] },
    { action: "Open the application", keys: ["↩"] },
    { action: "Pick the application", keys: ["X"] },
    { action: "Pick a range", keys: ["⇧", "Click"] },
    { action: "Pick every application shown", keys: ["⌘", "A"] },
    { action: "Clear the picked", keys: ["Esc"] },
  ] },
  { title: "Select", shortcuts: [
    { action: "Pick the open job", keys: ["X"] },
    { action: "Pick as you move", keys: ["⇧", "↑", "↓"] },
    { action: "Pick every job in the list", keys: ["⌘", "A"] },
    { action: "Act on the picked", keys: ["⌘", "K"] },
    { action: "Clear the picked", keys: ["Esc"] },
  ] },
];
