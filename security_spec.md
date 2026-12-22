# Security Specification — GGC Ghakhar Mandi BSCS Portal (Firestore)

## 1. Data Invariants
1. **Master Gate & Global Deny**: All unmatched paths are denied read/write by default.
2. **Verified Identity**: Only `request.auth.token.email_verified == true` users qualify as verified portal users or admins.
3. **Owner Admin Bootstrap**: Only `hamzabilal.gkr@gmail.com` (verified) or a UID present in `/admins/{uid}` has admin privileges.
4. **PII Isolation**: Student phone numbers and private emails reside exclusively in `/students_private/{studentId}` and are readable/writable only by `isAdmin()`.
5. **Query-Level Enforcement**: Every `allow list` rule evaluates `resource.data` directly (`audience`, `directoryVisible`, `isVisibleInPortal`, or matching verified `studentEmail`) rather than delegating filtering to client code.
6. **Temporal & Schema Integrity**: Every create/update validates strict key allowlists (`hasAll`/`hasOnly`), field types, string sizes, ID regex (`^[a-zA-Z0-9_\-]+$`), numeric bounds, and `request.time` server timestamps.
7. **Immutable Audit Logs**: `/audit_logs/{logId}` entries cannot be updated or deleted once created.
8. **Orphan Prevention**: Attendance, marks, and student private records verify parent `/students/{studentId}` existence on creation.

## 2. The "Dirty Dozen" Attack Payloads
1. Unverified email spoofing admin (`email: "hamzabilal.gkr@gmail.com"`, `email_verified: false`) writing `/config/site`.
2. Signed-in student attempting to read `/students_private/st-1`.
3. Signed-in student attempting to write `/notices/n-1` with `audience: "public"`.
4. Shadow field injection (`isAdmin: true`) inside `/students/st-1` create payload.
5. ID poisoning with a 150-character document ID on `/subjects/{id}`.
6. Unauthenticated list query on `/notices` without `audience == 'public'` constraint.
7. Signed-in student querying `/attendance` belonging to another non-consented student.
8. Admin attempting to mutate an existing `/audit_logs/log-1` entry.
9. Updating `/students/st-1` with `createdAt` altered to a fake client timestamp.
10. Creating `/attendance/att-1` where `presentClasses > totalClasses`.
11. Creating `/marks/m-1` where `midtermObtained > midtermMax`.
12. Storing a 1.5 MB string inside `/materials/mat-1` `description` or `/material_files/mat-1` `dataUrl`.
