/// <reference path="../pb_data/types.d.ts" />
// AJAS Services - database setup for PocketBase v0.23 or newer. Only creates NEW collections named ajas_*.
// Copy this file into the "pb_migrations" folder next to the pocketbase program
// and restart PocketBase (or run: ./pocketbase migrate up). Safe to run once.

migrate((app) => {
  const STAFF   = `@request.auth.id != ""`;
  const ADMIN   = `@request.auth.role = "admin"`;
  const PLANNER = `(${ADMIN} || @request.auth.can_plan = true)`;
  const AUDITOR = `(${ADMIN} || @request.auth.can_audits = true)`;
  const REGS    = `(${ADMIN} || @request.auth.can_registrations = true)`;

  // ------------------------------------------------------------ ajas_staff
  // AJAS has its OWN login collection, so other apps on the same PocketBase (and their "users") are never touched.
  const staff = new Collection({
    type: "auth", name: "ajas_staff",
    fields: [
      { type: "text", name: "name", max: 120 },
      { type: "select", name: "role", maxSelect: 1, values: ["admin", "hr", "employee"] },
      { type: "bool", name: "can_plan" },           // may open the full planner and edit it
      { type: "bool", name: "can_audits" },         // may add / edit audits shown on the website
      { type: "bool", name: "can_registrations" },  // may see audit registrations + enquiries
      { type: "bool", name: "disabled" },           // admin can switch an account off
    ],
    authRule: `disabled != true`,                    // switched-off accounts cannot sign in
    listRule: STAFF, viewRule: STAFF, createRule: ADMIN, deleteRule: ADMIN,
    // staff may change their own name/password, but never their own role or access flags
    updateRule: `${ADMIN} || (id = @request.auth.id && @request.body.role:isset = false && @request.body.can_plan:isset = false && @request.body.can_audits:isset = false && @request.body.can_registrations:isset = false && @request.body.disabled:isset = false)`,
    passwordAuth: { enabled: true, identityFields: ["email"] },
  });
  app.save(staff);
  const users = staff; // relations below point at ajas_staff

  // ----------------------------------------------------------- plan_years
  const planYears = new Collection({
    type: "base", name: "ajas_plan_years",
    fields: [
      { type: "number", name: "year", required: true, onlyInt: true, min: 2000, max: 2200 },
      { type: "text",   name: "note" },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_ajas_plan_years_year ON ajas_plan_years (year)"],
    listRule: STAFF, viewRule: STAFF,
    createRule: PLANNER, updateRule: PLANNER, deleteRule: PLANNER,
  });
  app.save(planYears);

  // -------------------------------------------------------- planner_tasks
  const tasks = new Collection({
    type: "base", name: "ajas_tasks",
    fields: [
      { type: "relation", name: "assignee", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { type: "text",   name: "title", required: true, max: 200 },
      { type: "select", name: "category", required: true, maxSelect: 1,
        values: ["client_work", "audit", "internal_audit", "training", "visit", "tbc", "marked", "office", "leave", "holiday", "other"] },
      { type: "date",   name: "start_date", required: true },
      { type: "date",   name: "end_date", required: true },
      { type: "text",   name: "note", max: 1000 },
      { type: "relation", name: "created_by", collectionId: users.id, maxSelect: 1 },
      { type: "autodate", name: "created", onCreate: true, onUpdate: false },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_ajas_tasks_start ON ajas_tasks (start_date)",
      "CREATE INDEX idx_ajas_tasks_assignee ON ajas_tasks (assignee)",
    ],
    // a person sees only their own tasks, unless Admin gave them planner access
    listRule: `${STAFF} && (assignee = @request.auth.id || ${PLANNER})`,
    viewRule: `${STAFF} && (assignee = @request.auth.id || ${PLANNER})`,
    createRule: PLANNER, updateRule: PLANNER, deleteRule: PLANNER,
  });
  app.save(tasks);

  // --------------------------------------------------------------- audits
  const audits = new Collection({
    type: "base", name: "ajas_audits",
    fields: [
      { type: "text",   name: "title", required: true, max: 200 },
      { type: "select", name: "kind", maxSelect: 1, values: ["audit", "internal_audit", "training", "seminar", "workshop"] },
      { type: "editor", name: "description", convertURLs: false },
      { type: "date",   name: "audit_date", required: true },
      { type: "text",   name: "start_time", max: 40 },
      { type: "text",   name: "location", max: 200 },
      { type: "date",   name: "last_registration" },
      { type: "number", name: "capacity", onlyInt: true, min: 0 },
      { type: "select", name: "status", required: true, maxSelect: 1, values: ["open", "closed", "cancelled", "completed"] },
      { type: "bool",   name: "published" },
      { type: "relation", name: "created_by", collectionId: users.id, maxSelect: 1 },
      { type: "autodate", name: "created", onCreate: true, onUpdate: false },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_ajas_audits_date ON ajas_audits (audit_date)"],
    listRule: `published = true || ${STAFF}`,
    viewRule: `published = true || ${STAFF}`,
    createRule: AUDITOR, updateRule: AUDITOR, deleteRule: AUDITOR,
  });
  app.save(audits);

  // -------------------------------------------------------- registrations
  const regs = new Collection({
    type: "base", name: "ajas_registrations",
    fields: [
      { type: "relation", name: "audit", required: true, collectionId: audits.id, maxSelect: 1, cascadeDelete: true },
      { type: "text",  name: "full_name", required: true, max: 120 },
      { type: "email", name: "email", required: true },
      { type: "text",  name: "phone", required: true, max: 30 },
      { type: "text",  name: "company", max: 160 },
      { type: "select", name: "status", maxSelect: 1, values: ["new", "confirmed", "attended", "cancelled"] },
      { type: "autodate", name: "created", onCreate: true, onUpdate: false },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_ajas_regs_unique ON ajas_registrations (audit, email)"],
    listRule: `${STAFF} && ${REGS}`,
    viewRule: `${STAFF} && ${REGS}`,
    // anyone on the website may register, but only for a published, open audit
    // that has not passed its last registration date, and cannot set their own status
    createRule: `@request.body.status:isset = false && @request.body.audit.published = true && @request.body.audit.status = "open" && (@request.body.audit.last_registration = "" || @request.body.audit.last_registration >= @now)`,
    updateRule: `${STAFF} && ${REGS}`,
    deleteRule: `${STAFF} && ${REGS}`,
  });
  app.save(regs);

  // ------------------------------------------------------------ enquiries
  const enq = new Collection({
    type: "base", name: "ajas_enquiries",
    fields: [
      { type: "text",  name: "name", required: true, max: 120 },
      { type: "text",  name: "phone", required: true, max: 30 },
      { type: "email", name: "email", required: true },
      { type: "text",  name: "company", max: 160 },
      { type: "text",  name: "nature", max: 120 },
      { type: "text",  name: "service", max: 120 },
      { type: "text",  name: "message", max: 3000 },
      { type: "autodate", name: "created", onCreate: true, onUpdate: false },
    ],
    listRule: `${STAFF} && ${REGS}`,
    viewRule: `${STAFF} && ${REGS}`,
    createRule: "",
    updateRule: null,
    deleteRule: `${STAFF} && ${REGS}`,
  });
  app.save(enq);

}, (app) => {
  for (const name of ["ajas_enquiries", "ajas_registrations", "ajas_audits", "ajas_tasks", "ajas_plan_years", "ajas_staff"]) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) {}
  }
});
