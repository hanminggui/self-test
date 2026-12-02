# 04: 全局导航头像切换与个人中心（/me）全景 Banner 特权门控

**What to build:**
让主动佩戴 `Cognitive Identity` 在全站个人高频表面即时兑现视觉特权：当用户已佩戴认知身份时，桌面端与移动端导航栏以及个人中心头像位优先渲染对应的纯矢量 `Cognitive Identity` 头像（取消佩戴立即无损恢复 OAuth 头像）；在个人中心（`/me`）严格依据 `equipped_identity_id` 门控顶部动态全景 Banner，未佩戴时展示中英双语引导卡片，并提供便捷的身份切换列表让用户自由在 OAuth 头像与任意已解锁 `Cognitive Identity` 之间切换。

**Blocked by:** 01: 纯矢量 8 原型 SVG 引擎、实例级 ID 隔离与主题固化导出, 02: 派生 Cognitive Identity 模型与非破坏性佩戴持久化 API

**Status:** ready-for-agent

- [ ] 当 `equipped_identity` 存在时，顶部导航栏、移动端抽屉菜单及个人中心头像框统一优先渲染 `CompositeArchetypeAvatar`；卸下后立即回退展示原始 OAuth 头像或默认占位。
- [ ] 个人中心（`/me`）严格以 `equipped_identity_id !== null` 作为顶部动态全景 Banner 的解锁条件：未佩戴时（含拥有历史测评但尚未佩戴的老用户）展示默认引导卡片，提示佩戴可解锁动态全景 Banner。
- [ ] 在个人中心提供清晰的身份选择器，允许用户在 OAuth 头像与各次已完成测评对应的 `Cognitive Identity` 之间一键佩戴、切换或卸下，并同步持久化与刷新视图。
- [ ] 个人中心 Banner、引导卡片及身份选择器在桌面端与移动端（如 `375px` / `390px`）均无横向溢出，遮罩渐变保持 WCAG AA 文字对比度，且全部文案支持中/英双语切换。
