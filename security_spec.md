# Security Specification — MEU ANO

## 1. Data Invariants
1. **Strict Private Ownership**: Every document under `/users/{userId}` and its subcollections (`lancamentos`, `metas_financeiras`, `habitos`, `compromissos`, `tarefas`, `metas_pessoais`, `sessoes_foco`) belongs strictly to `userId` (`ownerId == request.auth.uid && request.auth.uid == userId`).
2. **Email Verification**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Identity & Timestamps**: `ownerId` (or `uid` on profile) and `createdAt` can never change after creation; `createdAt == request.time` on create, `updatedAt == request.time` on create and update.
4. **No Shadow Fields**: Every `create` checks `hasAll` + `hasOnly` with exact schema keys; every `update` uses action-based `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
5. **Bounded Arrays & Strings**: Every string has `.size()` bounds and regex validation for IDs, dates (`YYYY-MM-DD`), and times (`HH:mm`). Arrays (`movs`, `feitos`, `etapas`) are strictly bounded (`<= 200`, `<= 400`, `<= 100`) and type-checked at index 0.

## 2. "Dirty Dozen" Malicious Payloads (all MUST be denied)
1. **Cross-user read**: User B attempts `get /users/userA/tarefas/t1`.
2. **Cross-user list**: User B attempts `list /users/userA/lancamentos`.
3. **Owner spoofing on create**: User A creates `/users/userA/tarefas/t1` with `ownerId: "userB"`.
4. **Shadow field on create**: User A creates `/users/userA/tarefas/t1` with extra key `isAdmin: true`.
5. **Shadow field on update**: User A updates `/users/userA/tarefas/t1` adding `role: "admin"`.
6. **Unverified email write**: User A with `email_verified: false` creates a lancamento.
7. **ID poisoning**: User A creates `/users/userA/habitos/` with a 300-char or invalid-char document ID.
8. **Invalid enum value**: User A creates a lancamento with `tipo: "hack"`.
9. **Negative / invalid numeric amount**: User A creates a lancamento with `valor: -100` or string `"10"`.
10. **Forged timestamp**: User A creates a tarefa with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`.
11. **Oversized array DoW**: User A updates a habit with `feitos` containing 500 entries.
12. **PII cross-user read**: User B attempts `get /users/userA` containing `email`.
