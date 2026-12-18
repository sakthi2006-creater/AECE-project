import { pgTable, serial, integer, text, doublePrecision, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const decisionsTable = pgTable(
  "decisions",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id"),
    scenario: text("scenario").notNull(),
    ethicalScore: doublePrecision("ethical_score").notNull(),
    decision: text("decision").notNull(),
    explanation: text("explanation").notNull(),
    alternatives: text("alternatives").notNull(),
    frameworkScores: text("framework_scores").notNull(),
    isOverridden: boolean("is_overridden").notNull().default(false),
    overrideDecision: text("override_decision"),
    overrideReason: text("override_reason"),
    timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_decisions_workspace").on(table.workspaceId)],
);

export const insertDecisionSchema = createInsertSchema(decisionsTable).omit({ id: true, timestamp: true });
export type InsertDecision = z.infer<typeof insertDecisionSchema>;
export type Decision = typeof decisionsTable.$inferSelect;

export const feedbackTable = pgTable("feedback", {
  id: serial("id").primaryKey(),
  decisionId: integer("decision_id")
    .notNull()
    .references(() => decisionsTable.id),
  workspaceId: integer("workspace_id"),
  actorUserId: integer("actor_user_id"),
  userFeedback: text("user_feedback").notNull(),
  comment: text("comment"),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
});

export const insertFeedbackSchema = createInsertSchema(feedbackTable).omit({ id: true, timestamp: true });
export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
export type Feedback = typeof feedbackTable.$inferSelect;
