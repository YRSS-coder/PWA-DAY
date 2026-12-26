# Days Glass · Personal ShiftCal

本地优先的纪念日 PWA：数据只存浏览器 localStorage，无后端、无上报、无外部 CDN，离线可用。

- 在线地址（GitHub Pages 开启后）：https://yrss-coder.github.io/PWA-DAY/
- iPhone：Safari 打开后「分享 → 添加到主屏幕」
- 备份：设置页导出 JSON / 系统分享备份；导入恢复前有二次确认与旧数据快照
- 缓存版本：`days-glass-pwa-v27`（sw.js）

文件：`index.html`（主体，样式内联）、`sw.js`（离线缓存）、`manifest.json`、`icons/icon.svg`（内嵌 JPG）。
- 功能：卡片墙 / 班表（按月轮换·按天周期·单日覆盖）/ 月历 / 时间轴 / 设置；备份 v2 含班表，兼容 v1 导入。
