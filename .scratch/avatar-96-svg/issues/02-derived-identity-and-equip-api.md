# 02: 派生 Cognitive Identity 模型与非破坏性佩戴持久化 API

**What to build:**
在后端建立基于已归属测评记录的 `Cognitive Identity` 动态派生与非破坏性佩戴持久化机制：从用户已认领或完成的测评会话实时派生不可变的 `CognitiveIdentityRecord` 列表，不在用户元数据中冗余复制测评记录；仅在用户元数据中持久化当前佩戴选择（`equipped_identity_id`），并保证原始第三方 OAuth 头像 URL 永不被覆盖；提供受属主权限保护的佩戴与卸下接口，并在个人资料、认证会话及认知资产接口中一致返回已佩戴身份与可用身份列表。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `GET /api/me/assets` 在保留 8 原型聚合图鉴（`Cognitive Asset`）的同时，返回按已完成会话实时派生的 `identities` 列表与当前 `equipped_identity_id`。
- [ ] 新增 `POST /api/me/identity/equip`，支持传入本人拥有的 `session_id` 完成佩戴，或传入 `null` 卸下认知身份并恢复 OAuth 头像；传入他人或不存在的 `session_id` 时返回明确的权限/不存在错误。
- [ ] 佩戴操作严格保持非破坏性：数据库与接口返回中的用户原始 `avatar_url` 保持原值不变；完成佩戴/卸下或重新登录后状态持久保留。
- [ ] `GET /api/auth/me` 与 `GET /api/me/profile` 返回当前解析好的 `equipped_identity` 摘要（含 `session_id`、`quadrant_code` 与 4 维 trait tiers），使前端全站无需额外查询即可渲染已佩戴头像。
- [ ] 通过 HTTP API 集成测试覆盖游客认领自动派生身份、跨用户越权佩戴拦截、幂等佩戴/卸下及原始 `avatar_url` 零改写断言。
