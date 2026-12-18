import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { projectsTable, usersTable, workspacesTable } from "./core";

export const aiSystemsTable = sqliteTable(
  "ai_systems",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    purpose: text("purpose").notNull(),
    ownerName: text("owner_name").notNull(),
    domain: text("domain").notNull().default("general"),
    riskTier: text("risk_tier").notNull().default("MODERATE"),
    deploymentStatus: text("deployment_status").notNull().default("SANDBOX"),
    lifecycleStatus: text("lifecycle_status").notNull().default("REVIEW"),
    documentationUrl: text("documentation_url"),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_ai_systems_workspace").on(table.workspaceId)],
);

export const modelsTable = sqliteTable(
  "models",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    aiSystemId: integer("ai_system_id").references(() => aiSystemsTable.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull(),
    modelIdentifier: text("model_identifier").notNull(),
    version: text("version").notNull().default("1.0"),
    isLocal: integer("is_local", { mode: "boolean" }).notNull().default(true),
    capabilitiesJson: text("capabilities_json").notNull().default("[]"),
    limitations: text("limitations"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_models_workspace").on(table.workspaceId)],
);

export const datasetsTable = sqliteTable(
  "datasets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description"),
    sourceType: text("source_type").notNull().default("csv"),
    rowCount: integer("row_count").notNull().default(0),
    columnCount: integer("column_count").notNull().default(0),
    schemaJson: text("schema_json").notNull().default("[]"),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => usersTable.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("idx_datasets_workspace").on(table.workspaceId)],
);
