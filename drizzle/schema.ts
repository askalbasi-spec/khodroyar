import { int, json, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const familyGarages = mysqlTable("family_garages", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  ownerId: int("ownerId").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const familyMembers = mysqlTable("family_members", {
  id: varchar("id", { length: 36 }).primaryKey(),
  garageId: varchar("garageId", { length: 36 }).notNull().references(() => familyGarages.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: mysqlEnum("role", ["owner", "editor", "viewer"]).notNull(),
  joinedAt: timestamp("joinedAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("family_members_user_unique").on(table.userId),
  uniqueIndex("family_members_garage_user_unique").on(table.garageId, table.userId),
]);

export const familyInvites = mysqlTable("family_invites", {
  id: varchar("id", { length: 36 }).primaryKey(),
  garageId: varchar("garageId", { length: 36 }).notNull().references(() => familyGarages.id, { onDelete: "cascade" }),
  codeHash: varchar("codeHash", { length: 64 }).notNull().unique(),
  role: mysqlEnum("role", ["editor", "viewer"]).notNull(),
  createdBy: int("createdBy").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expiresAt").notNull(),
  acceptedBy: int("acceptedBy").references(() => users.id, { onDelete: "set null" }),
  acceptedAt: timestamp("acceptedAt"),
  revokedAt: timestamp("revokedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const familySnapshots = mysqlTable("family_snapshots", {
  garageId: varchar("garageId", { length: 36 }).primaryKey().references(() => familyGarages.id, { onDelete: "cascade" }),
  revision: int("revision").default(1).notNull(),
  data: json("data").$type<unknown>().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type FamilyGarage = typeof familyGarages.$inferSelect;
export type FamilyMember = typeof familyMembers.$inferSelect;
