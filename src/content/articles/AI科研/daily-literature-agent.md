---
id: 31
title: "做一个每日文献推送工具"
excerpt: "从一句需求到能双击运行的工具：PubMed E-utilities + RSS 双通道抓取、DeepSeek 批量筛选、DOI 去重、Windows 定时任务。中间关键是 agent 反问了三个问题。"
category: "AI科研"
date: "2026-11-29"
readTime: "2 分钟"
tags:
  - "文献推送"
  - "自动化"
  - "Claude Code"
---

需求是一句话给的，但这一句里把身份、领域、期刊范围、输出格式、运行方式全写清了：

```text
我是中医药大学的教师，研究领域包括：中药网络药理学、多组学分析、复杂疾病机制、AI for Science
帮我做一个文献推荐工具：
1. 抓取最近 24 小时 Nature / Science / Cell / PNAS 及子刊（不含 Scientific Reports）、
   Pharmacological Research、Phytomedicine 的文章，以及 Nature/Science 上 AI for Science、AI agent 的文章
2. 每篇提取标题、链接、来源、简介
3. 输出 Markdown 报告到 output/
4. 双击直接运行
先别急着写代码，给我一个实现方案。
```

最后一句「先别急着写代码」很重要：它把这次对话从「让它猜」变成「让它先调研」。

## 它先做的事

1. 派 Explore 子代理摸目录——空的，从零开始。
2. 派研究子代理去查「怎么免费抓到 24 小时内新上线的文章」。
3. **用 AskUserQuestion 反问三个问题**：筛选方式（LLM 辅助 / 纯关键词 / 两者结合）、你手上有哪些 LLM API、要不要按分区归类。
4. 出方案，等你点 Accept。

那三个反问才是决定成品能不能用的地方。要是默认「纯关键词」，筛出来的东西一半跟你的方向无关；要是默认「全部 LLM 判定」，几百篇的 token 账单会教你做人。

## 技术选型

| 环节 | 做法 | 理由 |
| --- | --- | --- |
| 抓取 | PubMed E-utilities 为主 + RSS 为辅 | 前者给结构化元数据，后者补还没进 PubMed 的新文 |
| 去重 | 按 DOI | 两个来源必然重叠 |
| 筛选 | 每 20 篇一批送 DeepSeek，分「核心相关 / AI for Science / 跳过」 | 批量省 token，顺手写中文简介 |
| 交付 | `run.bat` 双击运行，报告按日期落 `output/` | 不碰命令行的人也能用 |

工程结构极简：`config.json` + `main.py` + `src/`（fetcher / filter / report 三个模块）+ `run.bat`，依赖只有 `requests`、`feedparser`、`openai`。

## 推进方式

先落 `PLAN.md` 和 `TODO.md`，然后**一步一个文件**：config → fetcher → filter → report → main，每完成一步勾一个 TODO。

好处是可回滚：某一步出问题只退一步，不用整体重来；而且你随时看得到进度，中途想改方向也方便。

## 跑通后的三轮迭代

| 迭代 | 改了什么 |
| --- | --- |
| 1 | 从手动运行改成每 2 天一次，用 Windows 定时任务 `schtasks` 固定 11:30 触发 |
| 2 | 加「已推送 DOI」的 JSON 记录，避免同一篇文章反复出现 |
| 3 | 新增「多组学与方法学」分区，报告从 Markdown 升级为 HTML（更好看、能直接发人） |

## 结论

它不会替你想清楚要什么，但你只要说清楚，它就能一次做对。真正决定质量的不是模型，是需求里那几条边界：期刊白名单、时间窗、排除项、输出格式、谁来运行。
