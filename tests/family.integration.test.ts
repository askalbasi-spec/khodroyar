import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { familyGarages, familyInvites, familyMembers, familySnapshots, users } from "../drizzle/schema";
import { familyRouter } from "../server/family";
import { getDb } from "../server/db";

const snapshot = {
  schemaVersion: 3,
  vehicles: [{ id: "vehicle-1", name: "خودروی آزمون", currentKm: 12500 }],
  entries: [],
  reminders: [],
  documents: [],
  tombstones: {},
};

describe.skipIf(process.env.MANUS_WEBDEV_TEST_ACTIVE !== "1")("family tRPC procedures with isolated MySQL", () => {
  it("enforces membership and viewer permissions, consumes invites once, and rejects stale revisions", async () => {
    const db = await getDb();
    if (!db) throw new Error("پایگاه‌دادهٔ آزمون در دسترس نیست.");

    const suffix = randomUUID();
    const openIds = ["owner", "viewer", "editor", "outsider"].map((role) => `${role}-${suffix}`);
    await db.insert(users).values(openIds.map((openId) => ({ openId, name: `آزمون ${openId}` })));
    const testUsers = await db.select().from(users).where(inArray(users.openId, openIds));
    const byOpenId = new Map(testUsers.map((user) => [user.openId, user]));
    const owner = byOpenId.get(openIds[0]);
    const viewer = byOpenId.get(openIds[1]);
    const editor = byOpenId.get(openIds[2]);
    const outsider = byOpenId.get(openIds[3]);
    if (!owner || !viewer || !editor || !outsider) throw new Error("کاربران آزمون ساخته نشدند.");

    const caller = (user: typeof owner) => familyRouter.createCaller({ req: {} as never, res: {} as never, user });
    const ownerApi = caller(owner);
    const outsiderApi = caller(outsider);
    const created = await ownerApi.create({ name: "خانوادهٔ آزمایشی", data: snapshot });

    await expect(outsiderApi.pull({ garageId: created.id })).rejects.toMatchObject({ code: "NOT_FOUND" });

    const viewerInvite = await ownerApi.createInvite({ garageId: created.id, role: "viewer" });
    const viewerJoin = await caller(viewer).acceptInvite({ code: viewerInvite.code });
    expect(viewerJoin.role).toBe("viewer");
    await expect(caller(viewer).push({ garageId: created.id, expectedRevision: 1, data: snapshot }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outsiderApi.acceptInvite({ code: viewerInvite.code })).rejects.toMatchObject({ code: "NOT_FOUND" });

    const editorInvite = await ownerApi.createInvite({ garageId: created.id, role: "editor" });
    await caller(editor).acceptInvite({ code: editorInvite.code });
    const changed = { ...snapshot, vehicles: [{ ...snapshot.vehicles[0], currentKm: 13000 }] };
    const firstPush = await caller(editor).push({ garageId: created.id, expectedRevision: 1, data: changed });
    expect(firstPush).toEqual({ ok: true, revision: 2 });

    const stalePush = await caller(editor).push({ garageId: created.id, expectedRevision: 1, data: snapshot });
    expect(stalePush).toMatchObject({ ok: false, revision: 2 });
    const pulled = await caller(viewer).pull({ garageId: created.id });
    expect(pulled.revision).toBe(2);
    expect((pulled.data as typeof snapshot).vehicles[0].currentKm).toBe(13000);

    // Isolated DB is discarded by manus-webdev-test; these deletes also keep reruns idempotent
    // if the runner is interrupted after test setup but before its normal teardown.
    await db.delete(familyMembers).where(eq(familyMembers.garageId, created.id));
    await db.delete(familySnapshots).where(eq(familySnapshots.garageId, created.id));
    await db.delete(familyInvites).where(eq(familyInvites.garageId, created.id));
    await db.delete(familyGarages).where(eq(familyGarages.id, created.id));
    await db.delete(users).where(inArray(users.openId, openIds));
  });
});
