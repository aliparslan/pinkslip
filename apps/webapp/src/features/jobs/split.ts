import { createContext, useContext } from "react";

export const SplitContext = createContext(false);

export const useSplit = () => useContext(SplitContext);
