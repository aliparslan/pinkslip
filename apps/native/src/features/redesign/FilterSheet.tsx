import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native-unistyles";
import { Button, Choice, Choices, SheetHeader, SheetModal, SheetScroll, SheetStep, useSheet } from "../../ui";

/** How long the ticks rest before their list is fetched. */
const DRAFT_SETTLES_MS = 250;

interface FilterSheetProps<T extends string> {
  title: string;
  options: readonly T[];
  label: (id: T) => string;
  chosen: readonly T[];
  onDone: (chosen: T[]) => void;
  /** The ticks so far, once they rest, so their list can load before Done. */
  onDraft?: (draft: T[]) => void;
}

/**
 * A chip's drawer, for more choices than a system menu holds (Paper "Chips
 * you choose, and a sort · Nov 9"): Location's places and Role's roles. Any
 * number of them; Any clears them. Nothing changes until Done, which slides
 * the sheet away as every sheet closes, and then the list and the chip
 * change, as the chips' menus wait for their glass. Changing them first held
 * the slide back while the list redrew (owner, 2026-11-11: "really weird").
 */
export function FilterSheet<T extends string>({ open, onClosed, onDone, ...props }: FilterSheetProps<T> & { open: boolean; onClosed: () => void }) {
  const done = useRef<T[] | null>(null);
  const closed = () => {
    const picked = done.current;
    done.current = null;
    onClosed();
    if (picked) onDone(picked);
  };
  return <SheetModal open={open} onClosed={closed}>
    <FilterStep {...props} onDone={(draft) => { done.current = draft; }} />
  </SheetModal>;
}

/** Inside the sheet, so Done can close it; mounted afresh each time it opens. */
function FilterStep<T extends string>({ title, options, label, chosen, onDone, onDraft }: FilterSheetProps<T>) {
  const { close } = useSheet();
  const [draft, setDraft] = useState<T[]>([...chosen]);
  const toggle = (id: T) => setDraft((now) => now.includes(id) ? now.filter((item) => item !== id) : [...now, id]);
  useEffect(() => {
    if (!onDraft || sameItems(draft, chosen)) return;
    const timer = setTimeout(() => onDraft(draft), DRAFT_SETTLES_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the ticks; `onDraft` `chosen` are left out
  }, [draft]);
  return <SheetStep id={title}>
    <SheetHeader title={title} />
    <SheetScroll style={styles.scroll} contentContainerStyle={styles.body}>
      <Choices>
        <Choice plain title="Any" selected={draft.length === 0} onPress={() => setDraft([])} />
        {options.map((id) => <Choice key={id} plain multiple title={label(id)} selected={draft.includes(id)} onPress={() => toggle(id)} />)}
      </Choices>
    </SheetScroll>
    <Button fullWidth onPress={() => { onDone(draft); close(); }}>Done</Button>
  </SheetStep>;
}

const sameItems = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item) => b.includes(item));

const styles = StyleSheet.create((theme) => ({
  scroll: { flexShrink: 1, marginHorizontal: -theme.ui.space["5"] },
  body: { paddingHorizontal: theme.ui.space["5"] },
}));
