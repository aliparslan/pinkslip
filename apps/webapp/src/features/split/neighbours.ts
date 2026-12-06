import { createContext, useContext } from "react";

export interface Neighbours {
  previous?: string;
  next?: string;
}

/** The ids of the jobs above and below the open one in the list beside it.
 * Empty when no list is showing (phones). */
export const NeighboursContext = createContext<(id: string) => Neighbours>(() => ({}));

export const useNeighbours = (id: string) => useContext(NeighboursContext)(id);

/** How many jobs the list beside shows: the empty pane only asks for a pick
 * when there's something to pick (live check, 2026-12-03). */
export const ListLengthContext = createContext(0);

/** The list's first job, which a wide Jobs shows before one is picked
 * (owner, 2026-12-05: not a mostly blank screen). */
export const FirstJobContext = createContext<string | undefined>(undefined);
