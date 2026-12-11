# 静态资源目录

游戏运行不强制需要下列图片/音效文件：缺失时页面会自动回退到
CSS 绘制的卡通色块（图片）或静默跳过（音效），不会报错。

把下列文件放入本目录（`public/assets/`）即可获得最佳画面与音效：

## 图片（路径与代码一致）
- `straw.png`   稻草
- `wood.png`    木棍
- `brick.png`   砖块
- `pig.png`     小猪
- `wolf.png`    大灰狼（温和的吹气测试员）
- `excavator.png` 挖掘机（第三关打地基）

> 缺少 `pig.png` / `wolf.png` 时会用内置的 CSS 卡通形象兜底。

## 音效（可选）
- `blow.mp3`     吹气声
- `cheer.mp3`    欢呼掌声
- `collapse.mp3` 倒塌哗啦声
- `dig.mp3`      挖掘音效

## 约定
- 代码中一律以 `/assets/xxx.png` 形式引用。
- Vite 构建时会把本目录内容原样复制到 `dist/assets/`。
- 首次触摸/点击页面时才会解锁音频（符合 Safari 音频策略）。