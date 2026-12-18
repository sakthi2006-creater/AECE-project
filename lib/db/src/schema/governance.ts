import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { usersTable, workspacesTable } from "./core";

/**
 * Append-only audit events table.
 * Enforced both at the repository layer (no update/delete methods) and via SQLite triggers.
 */
export const auditEventsTable = sqliteTable(
  "audit_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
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
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("idx_audit_events_workspace").on(table.workspaceId),
    index("idx_audit_events_created").on(table.createdAt),
  ],
);
