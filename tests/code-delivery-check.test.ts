import { describe, expect, it } from "bun:test";
import { checkCodeDelivery } from "../scripts/check-repo-rules";

describe("code delivery", () => {
  it("fails the call that omitted the send id", () => {
    const old = `expect(await deliverSendCode(context.env, "u1", "OGRULIke")).toBe(true);`;
    expect(checkCodeDelivery("tests/apply-sends.test.ts", old)[0]).toContain("send id");
    const signature = `export async function deliverSendCode(env: Env, userId: string, code: string, sendId?: string)`;
    expect(checkCodeDelivery("worker/apply/sends.ts", signature)[0]).toContain("optional");
    expect(checkCodeDelivery("worker/email/handler.ts", `deliverSendCode(env, userId, code, sendId)`)).toEqual([]);
  });
});
