/** A run of rows under one heading in the wide, one-line list. */
export interface ListSection {
  /** Empty while the headings are still being worked out: the space is held. */
  title: string;
  /** Index of its first row. A section with no rows of its own shares the next one's. */
  start: number;
  /** How many it holds; "25+" while more could still load into it. */
  count?: number | string;
  /** Says something rather than names a group ("Nothing new since 4:13 PM"):
   * drawn as a quiet line, not a heading. */
  note?: boolean;
}
