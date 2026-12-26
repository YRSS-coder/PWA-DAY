# Days Glass · Personal ShiftCal

本地优先的纪念日 PWA：数据只存浏览器 localStorage，无后端、无上报、无外部 CDN，离线可用。

- 在线地址（GitHub Pages 开启后）：https://yrss-coder.github.io/PWA-DAY/
- iPhone：Safari 打开后「分享 → 添加到主屏幕」
- 备份：设置页导出 JSON / 系统分享备份；导入恢复前有二次确认与旧数据快照
- 缓存版本：`days-glass-pwa-v47`（sw.js）

文件：`index.html`（主体，样式内联）、`sw.js`（离线缓存）、`manifest.json`、`icons/icon.svg`（内嵌 JPG）。
- 功能：卡片墙 / 班表（按月轮换·按天周期·单日覆盖·白早/夜早·调休标记·批量改班）/ 工资估算（班表底部入口，按月版本化配置、脱敏小眼睛、逐日明细、调休按平日口径、累计预扣个税估算）/ 月历 / 时间轴 / 设置；备份 v3 默认不含工资（可选完整备份含工资），兼容 v1/v2 导入。

