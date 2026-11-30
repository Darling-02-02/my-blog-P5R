---
id: 35
title: "scientific-writer 的 36 个技能"
excerpt: "K-Dense 的 claude-scientific-writer 把所有科研写作拆成 36 个可调用技能：装法、技能地图、两个 key 的用途，以及它和「让大模型写综述」的本质差别——它真的去查。"
category: "AI科研"
date: "2026-11-30"
readTime: "1 分钟"
tags:
  - "scientific-writer"
  - "Claude Code"
  - "技能"
---

这个插件把科研写作拆成 36 个可调用技能，覆盖文档、检索、写作、可视化、评审、基金全流程。它的定位不是「提示词合集」，是**一条能跑到交付物的流水线**。

## 装

```bash
# 方法一：从 GitHub 注册插件市场
/plugin marketplace add https://github.com/K-Dense-AI/claude-scientific-writer
/plugin install claude-scientific-writer

# 方法二：下载到本地，用本地路径注册
/plugin marketplace add D:/1-7_plugins/claude-scientific-writer
/plugin install claude-scientific-writer
```

装完重启终端。

## 36 个技能怎么分工

| 分类 | 技能 | 干什么 |
| --- | --- | --- |
| 文档处理 | docx / pdf / pptx / xlsx / markitdown | 建改文档、抽表格、转 Markdown |
| 研究与写作 | scientific-writing / literature-review / citation-management / research-lookup / peer-review / parallel-web | IMRAD 写作、多库检索、BibTeX、同行评审 |
| 临床医学 | clinical-reports / clinical-decision-support / treatment-plans | 病例报告、队列分析、循证方案 |
| 可视化与媒体 | scientific-slides / scientific-schematics / infographics / generate-image / pptx-posters / latex-posters | 幻灯片、通路图、信息图、海报 |
| 批判性思维 | scientific-critical-thinking / scholar-evaluation / hypothesis-generation | 方法论评估、偏倚检查、假设生成 |
| 专业工具 | paper-2-web / venue-templates / research-grants / market-research-reports | 论文转网页、期刊模板、基金申请 |

调用方式两种：直接说你要干什么让它自己选，或者点名——`/claude-scientific-writer:scientific-slides`。

## 两个 key

项目文件夹里放一个 `.env`：

```bash
OPENROUTER_API_KEY=sk-or-...
PARALLEL_API_KEY=...
```

| key | 用处 | 备注 |
| --- | --- | --- |
| Parallel | Web 检索与研究代理 | 新账号 $20 额度，QQ 邮箱也能注册 |
| OpenRouter | 多模型路由 | 需要绑卡买 credit |

这是它和普通提示词最大的差别：**它是真的去查，不是编**。没有这两个 key，检索类技能会降级——降级版本和普通大模型写综述没有本质区别。

## 一条通用经验

真正的决定发生在开工前那几个反问上。插件里几乎所有重活技能都走「架构师模式」：先问学术定位（学位论文 / 期刊综述 / 开题报告）、核心角度、要补哪些分析、交付格式，问完再动手。

这几个答案决定整篇文章的层级，别一律点「推荐」。
