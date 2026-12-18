import { pgTable, serial, integer, text, timestamp, index } from "drizzle-orm/pg-core";
import { usersTable, workspacesTable } from "./core";

/**
 * Append-only audit events table.
 * Enforced both at the repository layer (no update/delete methods) and via PostgreSQL triggers.
 */
export const auditEventsTable = pgTable(
  "audit_events",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id").references(() => workspacesTable.id, {
      onDelete: "set null",
    }),
    actorUserId: integer("actor_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    eventType: text("event_type").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    actionSummary: text("action_summary").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
    prevHash: text("prev_hash"),
    eventHash: text("event_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_audit_events_workspace").on(table.workspaceId),
    index("idx_audit_events_created").on(table.createdAt),
  ],
);
