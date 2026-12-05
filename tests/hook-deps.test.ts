import { describe, expect, it } from "bun:test";
import { checkHookDeps } from "../scripts/check-repo-rules";

const oldPalette = `const groups = useMemo(() => {
  if (open) built.current = commandGroups({ go, search, shortcuts, job, picked, tracker });
  return built.current;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
}, [open]);`;

describe("hook dependency comments", () => {
  it("fails the palette's see above", () => {
    expect(checkHookDeps("apps/webapp/src/features/commands/Commands.tsx", oldPalette)[0]).toContain("backticks");
  });

  it("accepts the omitted names and rejects one that is already a dependency", () => {
    const named = oldPalette.replace("see above", "`go` `search` `shortcuts` `job` `picked` `tracker`");
    expect(checkHookDeps("apps/webapp/src/features/commands/Commands.tsx", named)).toEqual([]);
    const listed = oldPalette.replace("see above", "`open`");
    expect(checkHookDeps("apps/webapp/src/features/commands/Commands.tsx", listed)[0]).toContain("`open`");
  });
});
