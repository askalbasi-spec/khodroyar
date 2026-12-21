import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { z } from "zod";

import { familyGarages, familyInvites, familyMembers, familySnapshots, users } from "../drizzle/schema";
import { getDb } from "./db";
import { protectedProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";

const MAX_SNAPSHOT_BYTES = 1_000_000;
const snapshotSchema = z.object({
  schemaVersion: z.number().int().min(1).max(3),
  vehicles: z.array(z.record(z.string(), z.unknown())).max(200),
  entries: z.array(z.record(z.string(), z.unknown())).max(20_000),
  reminders: z.array(z.record(z.string(), z.unknown())).max(5_000),
  documents: z.array(z.record(z.string(), z.unknown())).max(2_000).optional().default([]),
  tombstones: z.record(z.string(), z.string()).optional().default({}),
});

function requireDb(db: Awaited<ReturnType<typeof getDb>>) {
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "ذخیره‌ساز ابری در دسترس نیست." });
  return db;
}

async function requireMember(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, garageId: string, userId: number) {
  const [membership] = await db.select().from(familyMembers)
    .where(and(eq(familyMembers.garageId, garageId), eq(familyMembers.userId, userId))).limit(1);
  if (!membership) throw new TRPCError({ code: "NOT_FOUND", message: "فضای خانوادگی پیدا نشد یا دسترسی ندارید." });
  return membership;
}

function validateSnapshot(value: unknown) {
  const parsed = snapshotSchema.safeParse(value);
  if (!parsed.success) throw new TRPCError({ code: "BAD_REQUEST", message: "ساختار دادهٔ خودرویار معتبر نیست." });
  const normalized = parsed.data;
  const bytes = Buffer.byteLength(JSON.stringify(normalized), "utf8");
  if (bytes > MAX_SNAPSHOT_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "حجم داده برای همگام‌سازی بیش از حد مجاز است." });
  return normalized;
}

function hashCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

async function getSnapshot(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, garageId: string) {
  const [snapshot] = await db.select().from(familySnapshots).where(eq(familySnapshots.garageId, garageId)).limit(1);
  if (!snapshot) throw new TRPCError({ code: "NOT_FOUND", message: "دادهٔ همگام‌سازی این فضای خانوادگی موجود نیست." });
  return snapshot;
}

export const familyRouter = router({
  current: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb(await getDb());
    const [membership] = await db.select().from(familyMembers).where(eq(familyMembers.userId, ctx.user.id)).limit(1);
    if (!membership) return null;
    const [garage] = await db.select().from(familyGarages).where(eq(familyGarages.id, membership.garageId)).limit(1);
    const [snapshot] = await db.select({ revision: familySnapshots.revision }).from(familySnapshots)
      .where(eq(familySnapshots.garageId, membership.garageId)).limit(1);
    if (!garage || !snapshot) return null;
    const members = await db.select({ id: familyMembers.id, role: familyMembers.role, name: users.name, joinedAt: familyMembers.joinedAt })
      .from(familyMembers).innerJoin(users, eq(users.id, familyMembers.userId))
      .where(eq(familyMembers.garageId, membership.garageId));
    return { id: garage.id, name: garage.name, role: membership.role, revision: snapshot.revision, members };
  }),

  create: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(120), data: snapshotSchema })).mutation(async ({ ctx, input }) => {
    const db = requireDb(await getDb());
    const existing = await db.select({ id: familyMembers.id }).from(familyMembers).where(eq(familyMembers.userId, ctx.user.id)).limit(1);
    if (existing.length) throw new TRPCError({ code: "CONFLICT", message: "این حساب پیش‌تر عضو یک فضای خانوادگی است." });
    const data = validateSnapshot(input.data);
    const id = randomUUID();
    await db.transaction(async (tx) => {
      await tx.insert(familyGarages).values({ id, name: input.name.trim(), ownerId: ctx.user.id });
      await tx.insert(familyMembers).values({ id: randomUUID(), garageId: id, userId: ctx.user.id, role: "owner" });
      await tx.insert(familySnapshots).values({ garageId: id, revision: 1, data });
    });
    return { id, name: input.name.trim(), role: "owner" as const, revision: 1, data };
  }),

  pull: protectedProcedure.input(z.object({ garageId: z.string().uuid() })).query(async ({ ctx, input }) => {
    const db = requireDb(await getDb());
    const membership = await requireMember(db, input.garageId, ctx.user.id);
    const snapshot = await getSnapshot(db, input.garageId);
    const [garage] = await db.select({ name: familyGarages.name }).from(familyGarages).where(eq(familyGarages.id, input.garageId)).limit(1);
    return { name: garage?.name ?? "خانواده", role: membership.role, revision: snapshot.revision, data: snapshot.data };
  }),

  push: protectedProcedure.input(z.object({ garageId: z.string().uuid(), expectedRevision: z.number().int().positive(), data: snapshotSchema }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb(await getDb());
      const data = validateSnapshot(input.data);
      return db.transaction(async (tx) => {
        const membership = await requireMember(tx as never, input.garageId, ctx.user.id);
        if (membership.role === "viewer") throw new TRPCError({ code: "FORBIDDEN", message: "دسترسی شما فقط برای مشاهده است." });
        const current = await getSnapshot(tx as never, input.garageId);
        if (current.revision !== input.expectedRevision) {
          return { ok: false as const, revision: current.revision, data: current.data };
        }
        await tx.update(familySnapshots).set({ data, revision: current.revision + 1, updatedAt: new Date() })
          .where(and(eq(familySnapshots.garageId, input.garageId), eq(familySnapshots.revision, input.expectedRevision)));
        const latest = await getSnapshot(tx as never, input.garageId);
        if (latest.revision !== input.expectedRevision + 1) return { ok: false as const, revision: latest.revision, data: latest.data };
        return { ok: true as const, revision: latest.revision };
      });
    }),

  createInvite: protectedProcedure.input(z.object({ garageId: z.string().uuid(), role: z.enum(["editor", "viewer"]) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb(await getDb());
      const membership = await requireMember(db, input.garageId, ctx.user.id);
      if (membership.role !== "owner") throw new TRPCError({ code: "FORBIDDEN", message: "فقط مدیر فضای خانوادگی می‌تواند دعوت بسازد." });
      const active = await db.select({ id: familyInvites.id }).from(familyInvites)
        .where(and(eq(familyInvites.garageId, input.garageId), isNull(familyInvites.revokedAt), isNull(familyInvites.acceptedAt), gt(familyInvites.expiresAt, new Date())));
      if (active.length >= 10) throw new TRPCError({ code: "BAD_REQUEST", message: "حداکثر ۱۰ دعوت فعال مجاز است." });
      const code = randomBytes(20).toString("hex").toUpperCase();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await db.insert(familyInvites).values({
        id: randomUUID(), garageId: input.garageId, codeHash: hashCode(code), role: input.role,
        createdBy: ctx.user.id, expiresAt,
      });
      return { code, expiresAt };
    }),

  acceptInvite: protectedProcedure.input(z.object({ code: z.string().trim().min(20).max(64) })).mutation(async ({ ctx, input }) => {
    const db = requireDb(await getDb());
    const hash = hashCode(input.code);
    return db.transaction(async (tx) => {
      const [invite] = await tx.select().from(familyInvites).where(eq(familyInvites.codeHash, hash)).limit(1);
      if (!invite || invite.revokedAt || invite.expiresAt <= new Date()) {
        throw new TRPCError({ code: "NOT_FOUND", message: "کد دعوت نامعتبر یا منقضی شده است." });
      }
      if (invite.acceptedAt) {
        if (invite.acceptedBy !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "کد دعوت نامعتبر یا منقضی شده است." });
      } else {
        const existing = await tx.select({ id: familyMembers.id }).from(familyMembers).where(eq(familyMembers.userId, ctx.user.id)).limit(1);
        if (existing.length) throw new TRPCError({ code: "CONFLICT", message: "این حساب پیش‌تر عضو یک فضای خانوادگی است." });
        await tx.insert(familyMembers).values({ id: randomUUID(), garageId: invite.garageId, userId: ctx.user.id, role: invite.role });
        await tx.update(familyInvites).set({ acceptedBy: ctx.user.id, acceptedAt: new Date() })
          .where(and(eq(familyInvites.id, invite.id), isNull(familyInvites.acceptedAt), isNull(familyInvites.revokedAt), gt(familyInvites.expiresAt, new Date())));
      }
      const [garage] = await tx.select().from(familyGarages).where(eq(familyGarages.id, invite.garageId)).limit(1);
      const snapshot = await getSnapshot(tx as never, invite.garageId);
      return { id: invite.garageId, name: garage?.name ?? "خانواده", role: invite.role, revision: snapshot.revision, data: snapshot.data };
    });
  }),

  revokeInvite: protectedProcedure.input(z.object({ garageId: z.string().uuid(), inviteId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const db = requireDb(await getDb());
    const membership = await requireMember(db, input.garageId, ctx.user.id);
    if (membership.role !== "owner") throw new TRPCError({ code: "FORBIDDEN" });
    await db.update(familyInvites).set({ revokedAt: new Date() })
      .where(and(eq(familyInvites.id, input.inviteId), eq(familyInvites.garageId, input.garageId), isNull(familyInvites.revokedAt), isNull(familyInvites.acceptedAt)));
    return { success: true } as const;
  }),

  removeMember: protectedProcedure.input(z.object({ garageId: z.string().uuid(), memberId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const db = requireDb(await getDb());
    const owner = await requireMember(db, input.garageId, ctx.user.id);
    if (owner.role !== "owner") throw new TRPCError({ code: "FORBIDDEN" });
    const [target] = await db.select().from(familyMembers).where(and(eq(familyMembers.id, input.memberId), eq(familyMembers.garageId, input.garageId))).limit(1);
    if (!target || target.role === "owner") throw new TRPCError({ code: "BAD_REQUEST", message: "عضو موردنظر قابل حذف نیست." });
    await db.delete(familyMembers).where(and(eq(familyMembers.id, input.memberId), eq(familyMembers.garageId, input.garageId)));
    return { success: true } as const;
  }),

  leave: protectedProcedure.input(z.object({ garageId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const db = requireDb(await getDb());
    const membership = await requireMember(db, input.garageId, ctx.user.id);
    if (membership.role === "owner") throw new TRPCError({ code: "FORBIDDEN", message: "مدیر باید پیش از خروج، مدیریت را منتقل کند." });
    await db.delete(familyMembers).where(and(eq(familyMembers.id, membership.id), eq(familyMembers.userId, ctx.user.id)));
    return { success: true } as const;
  }),
});
