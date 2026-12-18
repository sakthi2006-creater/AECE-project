import { pgTable, serial, integer, doublePrecision, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const weightsTable = pgTable(
  "ethical_weights",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id"),
    updatedByUserId: integer("updated_by_user_id"),
    utilitarian: doublePrecision("utilitarian").notNull().default(0.25),
    deontological: doublePrecision("deontological").notNull().default(0.25),
    virtue: doublePrecision("virtue").notNull().default(0.2),
    care: doublePrecision("care").notNull().default(0.15),
    context: doublePrecision("context").notNull().default(0.15),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_weights_workspace").on(table.workspaceId)],
);

export const insertWeightsSchema = createInsertSchema(weightsTable).omit({ id: true, updatedAt: true });
export type InsertWeights = z.infer<typeof insertWeightsSchema>;
export type Weights = typeof weightsTable.$inferSelect;
