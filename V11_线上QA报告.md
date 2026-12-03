# SYC 海外官网 V11 · 线上验收报告

- 线上地址：https://www.singaporeyouth.com
- 部署分支：`main`（主体提交 `7e4543b`，验收材料 `0ac44df`）
- 抓取时间：2026-12-03 19:01–19:07（UTC+8）
- 验收方式：Playwright（Chrome）线上真机抓取 + 全量页面遍历
- 原始结果：`temp_v11_qa_live.json`、`temp_v11_qa_live2.json`、`temp_v11_live_heights.json`

## 一、逐项结果

| 编号 | 验收项 | 标准 | 线上实测 | 结论 |
| --- | --- | --- | --- | --- |
| 1.1 | 页面可访问 | 8 页 EN + 8 页 ZH 全部 200 | 16/16 全部 200 | 通过 |
| 1.2 | 一级导航数量 | 5–6 个 | 6 个：About / Network / Opportunities↗ / Initiatives / Partnerships / Contact | 通过 |
| 1.3 | 导航下拉 | Network、Initiatives 各有二级 | Global Network / Country Teams / Our Work / Youth & AI 共 4 项 | 通过 |
| 1.4 | 导航 CTA | 存在 | Partner with us | 通过 |
| 2.1 | 首页模块顺序 | Hero→Logo→Ways→Network→Teams→Action→AI→CTA | home-hero, home-metrics, home-logos, participation-pathways, home-network, home-teams, home-action, home-ai, closing | 通过 |
| 2.2 | 首页图像化 | Logo 条带 + 参与路径配图 + 案例大图 + AI 深色块 | 主区 8 张图，logos 存在，3 张路径配图，2 张案例图卡，AI 深色块存在 | 通过 |
| 2.3 | 首页高度 | 较 V10 6110px 明显缩短 | 5470px（−640px） | 通过 |
| 3.1 | Network 两栏等高 | 地图与详情高度差 ≤1px | 地图 790×423，详情 488×423，差值 0 | 通过 |
| 3.2 | 地图左宽占比 | 60–65% | 790/1280 ≈ 61.7% | 通过 |
| 3.3 | 目录位置 | 全宽、位于详情下方第二屏 | 目录宽 1280，位于详情下方（dirBelow=true） | 通过 |
| 3.4 | 目录列数与分页 | 桌面 4 列、每页 12 | 4 列，首屏可见 12 / 共 36 | 通过 |
| 3.5 | 地图打点 | 覆盖全部国家 | 36 个 pin，默认选中 Singapore | 通过 |
| 4.1 | Teams 国家数 | 36 国 | 36 | 通过 |
| 4.2 | 有成员国家 | 32 国（CSV 中 4 国不在 approved network） | 32 国 | 通过 |
| 4.3 | 成员行数 | 96 行（32×3） | 96 | 通过 |
| 4.4 | 姓名与职位可见 | 每卡显示 3 人姓名 + 职位 | 首卡 SG：Aarav Mehta / Country Director、Nadia Rahman / Partnerships Lead、Yuki Sato / Youth Engagement Lead | 通过 |
| 4.5 | 无头像 | 0 张人物头像 | 0 张 img | 通过 |
| 4.6 | 示例状态披露 | 顶部横幅 + 结果栏明确 preview | “Preview roster: 96 sample profiles across 32 countries. 4 countries are awaiting organisation-supplied names.”；结果栏 “1–12 of 36 · 96 sample profiles” | 通过 |
| 4.7 | 待名单国家 | 明确列出 | CH、PL、GH、IL | 通过 |
| 5.1 | 响应式无横向溢出 | 1440/768/390 × 4 页 × EN/ZH 均无溢出 | 24 组组合，0 溢出 | 通过 |
| 5.2 | 线上手机截图 | 390px 四页正常 | mobile home/network/teams/work 均正常 | 通过 |
| 6.1 | legacy 语言回退 | ja/ko/fr/ru 回英文并显示本地化提示 | 4 个语种均 302→英文页 + `?languageNotice=<locale>`，提示条可见、文案本地化、`html lang=en` | 通过 |
| 7.1 | 线上与本地一致性 | 截图高度一致 | 线上 5470 / 1857 / 3051 / 4296 = 本地构建同值 | 通过 |

## 二、页面高度对照

| 页面 | V10 线上 | V11 线上 | 变化 |
| --- | --- | --- | --- |
| 首页 | 6110px | 5470px | −640px |
| Global Network | 1754px | 1857px | +103px |
| Country Teams | 2244px | 3051px | +807px |
| Our Work | 3753px | 4296px | +543px |

Teams 与 Our Work 变高是内容补全的直接结果（96 位成员、案例实景图），首页变矮是文字压缩 + 图像替代的结果。

## 三、线上截图

修改前（V10 线上）：`screenshots/v11-before/`
修改后（V11 线上）：`screenshots/v11-live/`，含 en-home / en-network / en-teams / en-work 桌面 1440px，以及 mobile-home / mobile-network / mobile-teams / mobile-work 手机 390px。

对比页：`V11_线上前后对比.html`

## 四、遗留事项

| 项 | 说明 | 建议 |
| --- | --- | --- |
| CH、PL、GH、IL 四国团队 | CSV 未提供，页面沿用 “Local connection” 待定卡 | 由对应国家组织补名单后写入 `roster.preview.json` |
| 示例名册性质 | 当前为 preview/sample，非正式任命 | 转正式名册需 `approved`、`consentToPublish`、`approvalRef` 三字段齐备 |
| 图片版权说明 | 8 张 Pexels 摄影图仅作氛围，不声称 SYC 活动 | 如用于正式发布物料，补来源署名 |
| 未采用国家 | BE、FJ、MA、QA 不在当前 approved network，导入时未采用 | 若需上线，先补 network approved 状态 |
