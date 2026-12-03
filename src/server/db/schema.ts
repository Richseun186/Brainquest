import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import type { QuestionOption, QuestionType } from "@/lib/types";

/* -------------------------------------------------------------------------- */
/*  Schools & classes                                                         */
/* -------------------------------------------------------------------------- */

export const schools = pgTable(
  "schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 160 }).notNull(),
    state: varchar("state", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("schools_name_unique").on(t.name)],
);

export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(), // e.g. "JSS2 - Gold"
    levelSlug: varchar("level_slug", { length: 16 }), // suggested default level
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("classes_school_id_idx").on(t.schoolId),
    uniqueIndex("classes_school_name_unique").on(t.schoolId, t.name),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Users (Auth.js) + game profile                                            */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name"),
    email: text("email").unique(),
    emailVerified: timestamp("email_verified", { withTimezone: true }),
    image: text("image"),
    username: varchar("username", { length: 32 }),
    passwordHash: text("password_hash"),

    // BrainQuest profile — nickname is what other students see (privacy).
    nickname: varchar("nickname", { length: 32 }),
    avatarEmoji: varchar("avatar_emoji", { length: 8 }).default("🦉"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Africa/Lagos"),
    role: varchar("role", { length: 16 }).notNull().default("student"), // student | admin

    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),

    // Denormalised progress (source of truth is daily_progress, kept in sync for fast reads).
    currentLevelOrder: integer("current_level_order").notNull().default(1),
    xp: integer("xp").notNull().default(0),
    streak: integer("streak").notNull().default(0),
    longestStreak: integer("longest_streak").notNull().default(0),
    lastActiveDayKey: varchar("last_active_day_key", { length: 10 }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_username_unique").on(t.username),
    index("users_school_id_idx").on(t.schoolId),
    index("users_class_id_idx").on(t.classId),
    index("users_email_idx").on(t.email),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.providerAccountId] }),
    index("accounts_user_id_idx").on(t.userId),
  ],
);

// Auth.js database sessions (unused when using JWT strategy, kept for completeness).
export const authSessions = pgTable(
  "auth_sessions",
  {
    sessionToken: text("session_token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (t) => [index("auth_sessions_user_id_idx").on(t.userId)],
);

export const authVerificationTokens = pgTable(
  "auth_verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/* -------------------------------------------------------------------------- */
/*  Levels                                                                    */
/* -------------------------------------------------------------------------- */

export const levels = pgTable(
  "levels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 16 }).notNull(), // jss1 ... ss3
    order: integer("order").notNull(), // 1..6 (easiest → hardest)
    title: varchar("title", { length: 64 }).notNull(), // "Curious Cub"
    badgeEmoji: varchar("badge_emoji", { length: 8 }).notNull(), // 🐣
    description: text("description"),
    checkpointTarget: integer("checkpoint_target").notNull().default(8),
    checkpointTotal: integer("checkpoint_total").notNull().default(10),
    rewardXp: integer("reward_xp").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("levels_slug_unique").on(t.slug), uniqueIndex("levels_order_unique").on(t.order)],
);

/* -------------------------------------------------------------------------- */
/*  Questions                                                                 */
/* -------------------------------------------------------------------------- */

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable seed/admin key, e.g. "jss1-01" — makes seeding idempotent. */
    slug: varchar("slug", { length: 64 }),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 32 }).notNull().$type<QuestionType>(),
    difficulty: integer("difficulty").notNull().default(1), // 1..5, steadily harder
    prompt: text("prompt").notNull(),
    hint: text("hint"), // shown when the student spends a 💡 Hint
    imageUrl: text("image_url"),
    /** Four illustrations for a "4 Pics 1 Word" question (empty otherwise). */
    imageUrls: jsonb("image_urls").$type<string[]>().notNull().default([]),
    imagePrompt: text("image_prompt"), // used by the seed script to generate illustrations
    options: jsonb("options").$type<QuestionOption[]>().notNull(),
    // For multiple-choice questions this is an option id; for "4 Pics 1 Word" it is
    // the target word. Never sent to the client until the answer is submitted.
    answer: varchar("answer", { length: 64 }).notNull(),
    explanation: text("explanation").notNull(),
    active: boolean("active").notNull().default(true),
    /** Where the question came from: the curated "seed" bank, or auto-"generated" daily. */
    source: varchar("source", { length: 16 }).notNull().default("seed"),
    /** Content day (YYYY-MM-DD, UTC) a generated question belongs to; null = evergreen. */
    dayKey: varchar("day_key", { length: 10 }),
    /** "approved" = shown to students; "pending" = awaiting admin review. */
    status: varchar("status", { length: 16 }).notNull().default("approved"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("questions_level_id_idx").on(t.levelId),
    index("questions_type_idx").on(t.type),
    index("questions_day_key_idx").on(t.dayKey),
    uniqueIndex("questions_slug_unique").on(t.slug),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Play sessions & attempts                                                  */
/* -------------------------------------------------------------------------- */

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    dayKey: varchar("day_key", { length: 10 }).notNull(), // YYYY-MM-DD in the user's timezone
    // The exact, ordered list of question ids dealt for this session. Persisted
    // so the deal never changes mid-session if an admin edits the question bank.
    questionIds: jsonb("question_ids").$type<string[]>().notNull().default([]),
    correctCount: integer("correct_count").notNull().default(0),
    totalAnswered: integer("total_answered").notNull().default(0),
    status: varchar("status", { length: 16 }).notNull().default("active"), // active | passed | failed
    passed: boolean("passed").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_day_key_idx").on(t.dayKey),
    index("sessions_user_day_idx").on(t.userId, t.dayKey),
    // One paper per level per local day.
    uniqueIndex("sessions_user_level_day_unique").on(t.userId, t.levelId, t.dayKey),
  ],
);

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    dayKey: varchar("day_key", { length: 10 }).notNull(),
    selectedOption: varchar("selected_option", { length: 64 }),
    isCorrect: boolean("is_correct").notNull().default(false),
    usedHelp: varchar("used_help", { length: 16 }), // hint | fifty_fifty | skip | null
    timeMs: integer("time_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("attempts_user_id_idx").on(t.userId),
    index("attempts_day_key_idx").on(t.dayKey),
    index("attempts_session_id_idx").on(t.sessionId),
    // A session deals each question at most once — this stops double submission.
    uniqueIndex("attempts_session_question_unique").on(t.sessionId, t.questionId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Daily progress — the per-user, per-timezone "day" record                  */
/* -------------------------------------------------------------------------- */

export const dailyProgress = pgTable(
  "daily_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dayKey: varchar("day_key", { length: 10 }).notNull(),
    levelId: uuid("level_id").references(() => levels.id, { onDelete: "set null" }),
    questionsAttempted: integer("questions_attempted").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    checkpointMet: boolean("checkpoint_met").notNull().default(false),
    helpsUsed: integer("helps_used").notNull().default(0),
    xpEarned: integer("xp_earned").notNull().default(0),
    // The day on which this row was finalised by the cron job.
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("daily_progress_user_day_unique").on(t.userId, t.dayKey),
    index("daily_progress_user_id_idx").on(t.userId),
    index("daily_progress_day_key_idx").on(t.dayKey),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Help usage — Postgres mirror of the Redis per-day help counter            */
/* -------------------------------------------------------------------------- */

export const helpUsage = pgTable(
  "help_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dayKey: varchar("day_key", { length: 10 }).notNull(),
    helpType: varchar("help_type", { length: 16 }).notNull(), // hint | fifty_fifty | skip
    usedCount: integer("used_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("help_usage_user_day_type_unique").on(t.userId, t.dayKey, t.helpType),
    index("help_usage_user_id_idx").on(t.userId),
    index("help_usage_day_key_idx").on(t.dayKey),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Leaderboard snapshots — Redis sorted sets synced down to Postgres         */
/* -------------------------------------------------------------------------- */

export const leaderboardSnapshots = pgTable(
  "leaderboard_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scope: varchar("scope", { length: 16 }).notNull(), // class | school | global
    scopeId: uuid("scope_id"), // school id / class id (null for global)
    dayKey: varchar("day_key", { length: 10 }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
    xp: integer("xp").notNull(),
    streak: integer("streak").notNull(),
    correctCount: integer("correct_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("leaderboard_snapshots_scope_idx").on(t.scope, t.scopeId, t.dayKey),
    index("leaderboard_snapshots_user_id_idx").on(t.userId),
    index("leaderboard_snapshots_day_key_idx").on(t.dayKey),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Inferred row types                                                        */
/* -------------------------------------------------------------------------- */

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type School = typeof schools.$inferSelect;
export type Class = typeof classes.$inferSelect;
export type Level = typeof levels.$inferSelect;
export type NewLevel = typeof levels.$inferInsert;
export type Question = typeof questions.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
export type DailyProgress = typeof dailyProgress.$inferSelect;
export type HelpUsage = typeof helpUsage.$inferSelect;
export type LeaderboardSnapshot = typeof leaderboardSnapshots.$inferSelect;
export type AuthSession = typeof authSessions.$inferSelect;

/* -------------------------------------------------------------------------- */
/*  Relations                                                                 */
/* -------------------------------------------------------------------------- */

export const usersRelations = relations(users, ({ one, many }) => ({
  school: one(schools, { fields: [users.schoolId], references: [schools.id] }),
  klass: one(classes, { fields: [users.classId], references: [classes.id] }),
  sessions: many(sessions),
  attempts: many(attempts),
  dailyProgress: many(dailyProgress),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  school: one(schools, { fields: [classes.schoolId], references: [schools.id] }),
  students: many(users),
}));

export const levelsRelations = relations(levels, ({ many }) => ({
  questions: many(questions),
  sessions: many(sessions),
}));

export const questionsRelations = relations(questions, ({ one, many }) => ({
  level: one(levels, { fields: [questions.levelId], references: [levels.id] }),
  attempts: many(attempts),
}));

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
  level: one(levels, { fields: [sessions.levelId], references: [levels.id] }),
  attempts: many(attempts),
}));

export const attemptsRelations = relations(attempts, ({ one }) => ({
  session: one(sessions, { fields: [attempts.sessionId], references: [sessions.id] }),
  question: one(questions, { fields: [attempts.questionId], references: [questions.id] }),
  user: one(users, { fields: [attempts.userId], references: [users.id] }),
}));
