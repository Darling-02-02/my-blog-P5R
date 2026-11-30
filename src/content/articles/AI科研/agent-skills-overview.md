---
id: 40
title: "scientific-agent-skills 的能力地图"
excerpt: "K-Dense 的另一个包：78+ 数据库入口、输入端/执行端/输出端三张表，以及最有价值的一步——开工前先做依赖体检，别等 Phase 5 才发现缺 rdkit。"
category: "AI科研"
date: "2026-11-30"
readTime: "2 分钟"
tags:
  - "scientific-agent-skills"
  - "技能包"
  - "环境"
---

这个包和「一个插件打包一堆写作技能」不同：它按**科研流程阶段**组织，从数据库取数到出报告是一条链。

## 装

```powershell
npx skills add K-Dense-AI/scientific-agent-skills
```

这是 Agent Skills 开放标准的官方装法，Claude Code、Codex、Gemini CLI、Cursor 都能自动发现。也可以下仓库，把需要的技能目录拷进项目。

## 它解决什么

定位很明确：**不是单点工具集，而是面向科研任务的可组合能力层**。

| 维度 | 内容 |
| --- | --- |
| 入口 | 78+ 公共数据库 / 数据访问入口 |
| 多模态 | 文档、图像、表格、科研图形与演示 |
| 端到端 | 从检索、分析到写作与交付 |

三个痛点：数据库繁多、接口割裂、检索方式不统一；输出形式多样，文档/图/汇报之间切换成本高；高价值任务需要分析、写作、可视化同时推进。

## 三端能力地图

**输入端（知识与数据）**

| 板块 | 典型能力 |
| --- | --- |
| 数据库访问 | PubMed、ChEMBL、UniProt、PDB、Ensembl、GEO、ClinicalTrials 等 |
| 科研检索与证据汇总 | 多库联合检索、去重、证据表 |
| 平台集成 | Zotero、GitHub、网页研究、云服务 |

**执行端（分析与建模）**

| 板块 | 典型能力 |
| --- | --- |
| 生命科学 / 生物信息 | 序列比对、组学分析、结构预测、通路富集 |
| 机器学习 / 建模 | 特征筛选、模型训练、分子性质预测 |
| 实验与自动化 | 实验设计、批量脚本、流程编排 |

**输出端（交付）**

| 板块 | 典型能力 |
| --- | --- |
| 文档与报告 | Word / PDF / PPTX 生成、模板套用 |
| 可视化与演示 | 科研插图、信息图、幻灯片、海报 |
| 标准化模板 | 期刊格式、基金模板、报告骨架 |

三个特点：专业边界清晰（每个技能只干一类事）、从方法到交付闭环（不是只给一段代码）、适合扩展（加新技能不影响老流程）。

## 最有价值的一步：依赖体检

这一步很多人跳过，结果跑到 Phase 5 才发现缺包。正确做法是先问一句：

```text
我安装了 scientific-agent-skills 这个插件，请帮我看看 docs 文件夹里 @examples.md 里面，
Example 1: Discovery of Novel EGFR Inhibitors for Lung Cancer，要运行这个 workflow，
我的电脑还需要安装什么？
```

它会派 Explore 子代理去读 `examples.md` 和各技能的依赖声明（一个真实记录：27 次工具调用、107.7k token、1 分 38 秒），再跑环境探测：

```bash
python --version; conda --version; uv --version; pip --version
nvidia-smi --query-gpu=name --format=csv,noheader
python -c "import rdkit; print(rdkit.__version__)"
```

然后给一张「已装 / 需装」对照表。实测机器上已有：Python 3.12.9、pip 24.3.1、rdkit 2025.09.6、numpy 2.4.3、pandas 2.3.3、scipy 1.17.1、scikit-learn 1.8.0，显卡 RTX 5070 Laptop；缺的是 conda、uv 和几个对接/可视化包。

十分钟体检，省掉后面两小时瞎试。

## 在线版怎么选

K-Dense 还有在线版（app.k-dense.ai），可以在网页里建项目、跑同样的流程。

| | 本地技能包 | K-Dense Web |
| --- | --- | --- |
| 数据 | 全在自己机器上 | 上传到平台 |
| 环境 | 自己装依赖 | 平台预置 |
| 定制 | 可改技能文件 | 受限 |
| 适合 | 有敏感数据、要复用私有流程 | 快速试一次、不想折腾环境 |
