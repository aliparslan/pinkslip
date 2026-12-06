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

const processes = output("ps", ["-axo", "pid=,ppid=,command="]).split("\n")
  .map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/))
  .filter((match): match is RegExpMatchArray => match !== null)
  .map((match) => ({ pid: Number(match[1]), ppid: Number(match[2]), command: match[3]! }));
const NODE_INSPECTOR_PORT = "9229";
const parents = new Map(processes.map((entry) => [entry.pid, entry.ppid]));
const selfAndAncestors = new Set<number>();
for (let pid: number | undefined = process.pid; pid && !selfAndAncestors.has(pid); pid = parents.get(pid)) selfAndAncestors.add(pid);

const running = processes
  .filter((entry) => /\bvite\b/.test(entry.command) && /\bdev\b/.test(entry.command) && !selfAndAncestors.has(entry.pid))
  .map((entry) => [entry.command, String(entry.pid)] as const)
  .filter(([, pid]) => output("lsof", ["-a", "-p", pid, "-d", "cwd", "-Fn"]).includes(`n${webapp}`));

if (running.length > 0) {
  const pid = running[0]![1];
  const port = [...output("lsof", ["-a", "-P", "-p", pid, "-iTCP", "-sTCP:LISTEN", "-Fn"]).matchAll(/:(\d+)$/gm)].map((hit) => hit[1]).sort((a, b) => Number(a) - Number(b)).find((found) => found !== NODE_INSPECTOR_PORT);
  console.error(`A webapp dev server is already running here (pid ${pid}${port ? `, port ${port}` : ""}). Use that one; a second breaks its dependency cache.`);
  process.exit(1);
}
