# Project Architecture & Product Rules

## Single-Admin Operating Model

- This offline-first desktop application runs on a single computer and is managed strictly by a single **`ADMIN`** operator.
- Design and build all new features, UI screens, workflows, settings, notifications, reports, and documentation around the single **`ADMIN`** user.
- Do **not** design or add UI screens, tabs, permission toggles, or user-facing workflows around `ACCOUNTANT` or `STAFF` roles unless explicitly requested in the future (keep the `Users & Roles` management tab hidden).
- Do not break existing backend automated RBAC tests unless explicitly asked to remove legacy roles; focus product development exclusively on the **`ADMIN`** experience.
