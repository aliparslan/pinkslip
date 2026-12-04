/**
 * Refuses to start a second `vite dev` in this checkout's apps/webapp. Every
 * one shares node_modules/.vite, so a second server re-bundling dependencies
 * breaks the first ("file does not exist … in the optimize deps directory").
 * Runs before `bun run dev` in apps/webapp.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const webapp = join(import.meta.dir, "../apps/webapp");
const output = (command: string, args: string[]) => {
  try {
    return execFileSync(command, args, { encoding: "utf8" });
  } catch {
    return "";
  }
};

const running = output("ps", ["-axo", "pid=,command="]).split("\n")
  .map((line) => line.trim().match(/^(\d+)\s+(.*)$/))
  .filter((match): match is RegExpMatchArray => match !== null && /\bvite\b/.test(match[2]!) && /\bdev\b/.test(match[2]!) && Number(match[1]) !== process.pid)
  .filter((match) => output("lsof", ["-a", "-p", match[1]!, "-d", "cwd", "-Fn"]).includes(`n${webapp}`));

if (running.length > 0) {
  const pid = running[0]![1]!;
  // Its web port, not the debugger's.
  const port = [...output("lsof", ["-a", "-P", "-p", pid, "-iTCP", "-sTCP:LISTEN", "-Fn"]).matchAll(/:(\d+)$/gm)].map((hit) => hit[1]).sort((a, b) => Number(a) - Number(b)).find((found) => found !== "9229");
  console.error(`A webapp dev server is already running here (pid ${pid}${port ? `, port ${port}` : ""}). Use that one; a second breaks its dependency cache.`);
  process.exit(1);
}
