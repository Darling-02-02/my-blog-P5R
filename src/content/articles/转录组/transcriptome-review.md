---
id: 42
title: "转录组分析全流程复习"
excerpt: "从 FASTQ 结构、Illumina 测序原理、hisat2 比对与 SAM/BAM 格式，到 count 矩阵、DESeq2 差异分析、机器学习评估与论文图谱的完整笔记。"
category: "转录组"
date: "2026-12-15"
readTime: "23 分钟"
tags:
  - "RNA-seq"
  - "hisat2"
  - "SAM"
  - "BAM"
  - "DESeq2"
  - "可视化"
---

## 1. 数据来源

airway / GSE52778，ENA 编号 `SRR1039508`，双端 63 bp，**2,293 万个片段**（= 4,587 万条 read）。ENA 给拆好的 `_1/_2.fastq.gz`，SRA 的 `.sra` 要 `fasterq-dump` 转。

**验算** —— 22,935,521 × 63 × 2 = 2,889,875,646，等于 ENA 的 `base_count`，说明数据没缺。

## 2. FASTQ 结构

固定 4 行一条 read。

```
@SRR1039508.1 HWI-ST177:290:C0TECACXX:1:1101:1225:2130/1
TCTGG...(63 个碱基)
+
JJJJ...(63 个字母)
```

**第 1 行** —— `@` 开头，末尾 `/1` `/2` 分双端，同一对 read 坐标相同只差末尾编号。

**第 2 行** —— 碱基，只有 A/T/C/G/N。

**第 3 行** —— `+` 开头，可忽略。

**第 4 行** —— **Phred+33**：ASCII 码减 33 就是质量值。`J`=41（错误率 0.008%），`#`=2（63%）。

**低质量区就是 N 扎堆的地方**——读长末端信号衰减，判不出碱基就标 N，质量值同时掉底。

## 3. seqkit 看 FASTQ

```
seqkit stats SRR1039508_1.fastq.gz SRR1039508_2.fastq.gz

file                    format  type  num_seqs      sum_len  min_len  avg_len  max_len
SRR1039508_1.fastq.gz   FASTQ   DNA   22,935,521  1,444,937,823  63     63     63
```

**num_seqs** 是 read 条数；**sum_len** = 条数 × 63；**min/avg/max 都是 63** 说明等长（Illumina 固定循环数），不相等则要么长读长、要么做过 trimming；**type 显示 DNA** 是因为测的是 cDNA。

**它只数 read**——不比对不注释，数出来的不是基因、不是转录本。

```
zcat f.fastq.gz | head -8    # 前 2 条（gz 直接 cat 是乱码）
zcat f.fastq.gz | wc -l      # 行数 ÷4 = read 数
```

## 4. FASTA

`>` 开头的描述行 + 序列行，**没有质量值**，这是和 FASTQ 唯一的本质区别。

num_seqs 数出什么取决于文件：`genome.fa` 是染色体数（人类主装配 25）、`transcripts.fa` 是转录本数（人类 24.9 万）、自己的 `P450.fa` 数出来就是家族成员数。蛋白 FASTA 的 type 显示 `Protein`，**长度单位是氨基酸不是碱基**。

```
seqkit grep -n -p gene_00012 genes.fa    # 按名字精确取一条
seqkit stats -a genes.fa                 # 额外给 N50、GC
```

## 5. 文件各管什么

**fastq.gz** —— read 加质量值。

**annotation.gtf** —— 基因和转录本的位置，一行一个 feature（gene / transcript / exon / CDS）。**数 transcript_id 有几个不同值，才知道一基因几个转录本**。

**transcripts.fa** —— 转录本序列，从基因组加注释提取。

**aligned.bam** —— read 贴在哪儿，hisat2 或 STAR 产生。

**counts.tsv** —— 每基因多少 read，featureCounts 定量得到，本质是基因 × 样本矩阵。

**GTF 九列** —— 染色体、来源、feature、起点、终点、分数、链、读框、属性。

## 6. 五个层次

`genome.fa`（3.1 Gb）→ `fastq.gz`（几千万条 read，每条 50–250 bp）→ `annotation.gtf`（6 万基因 / 25 万转录本）→ `.bam`（read 贴在哪儿）→ `counts.tsv`（每基因多少 read）。

一句话记：**FASTQ 里没有基因、没有转录本，只有一堆来源未知的 read**。

## 7. 整体流程

![RNA-seq 流程](/images/转录组/rnaseq_workflow.png)

五步：**取样 → RNA 分离纯化 → 打断/建 cDNA 文库/加接头 → 上机测序 → 比对**。

### 关键分岔

**测 mRNA** —— polyA 富集，oligo-dT 磁珠抓 mRNA 的 polyA 尾。

**测 ncRNA** —— rRNA 移除，ncRNA 多数没 polyA 尾，只能反过来把占 80–90% 的 rRNA 钓掉。

**两条路线二选一，不是串联。**

### polyA 尾

mRNA 转录完后在 3′ 端加的一串腺嘌呤（约 50–250 nt），作用是稳定 mRNA、帮助出核和翻译。**这是真核 mRNA 的身份证**，所以 oligo-dT 能挑出它，rRNA/tRNA 没这个尾就跟着废液走。

### mRNA vs ncRNA

**mRNA** 翻译成蛋白，占总 RNA 仅 1–5%；**ncRNA** 不翻译、自己干活，占约 95%（rRNA 80–90%、tRNA 10–15%）。ncRNA 七类：rRNA 核糖体、tRNA 搬氨基酸、snRNA 剪接体、snoRNA 修饰 rRNA、miRNA 抑制翻译、lncRNA 调控（>200 nt）、circRNA 环状。

### 第 5 步看什么

比对回基因组后能区分 RNA 前体、成熟转录本、可变剪接区。**跨剪接位点的 read**能证明某外显子被跳过，从而识别 isoform 切换。

## 8. 选型三问

建库方式、单双端、深度**不是三个独立选择**，而是同一个分析目标推出来的三个结果。

### 建库

**完整真核、只关心 mRNA** —— polyA 富集。

**降解样本（FFPE）** —— rRNA 去除，降解从 3′ 端起、polyA 尾就在 3′ 端，尾巴断了磁珠抓不住。

**原核** —— 必须 rRNA 去除，细菌 mRNA 没有 polyA 尾。

**补一条** —— 真核想测 lncRNA 或 pre-mRNA 也得 rRNA 去除，「完整真核 → polyA」只在只关心 mRNA 时成立。

### 单端还是双端

**定量 SE75 够** —— 要求只有一条：read 能唯一贴到目标基因。3 Gb 基因组上 75 bp 偶然匹配概率近乎为零。

**剪接或新转录本用 PE100–150** —— 双端多买的不是「更长」，是**跨 gap**：一对 read 中间可以有 gap，能横跨内含子，直接证明两个外显子连着。另外还能去重定向。

**单端做不了融合检测** —— 断点要求 read 跨两个基因交界。所以「融合 ≥100M」隐含前提是双端。

### 深度

**基因检出数 > 10,000** —— 人类蛋白编码 2 万，但受组织限制：有的组织本身只表达 1.2 万，再深也上不去。是参考线不是及格线。

**饱和曲线** —— 要分清基因层面（几千万 read 就平）还是转录本层面（1 亿还没平）。

**样本间相关性** —— 同组 > 0.9 正常；**全都 > 0.98 反而可疑**，可能是样本搞混了。

**三条串起来** —— 定量 → polyA + SE75 + 20–30M；看 isoform → 双端 + 100M 以上；找融合 → 双端 + ≥100M。

## 9. 提取与质控

**四个指标** —— 浓度用 Qubit 荧光法（≥50–100 ng/μL、总量 ≥500 ng）；A260/280 合格 1.8–2.1；A260/230 合格 2.0–2.2；RIN ≥ 7。

**NanoDrop 看纯度、Qubit 看浓度** —— 紫外法受 DNA、盐、酚干扰，荧光染料只结合 RNA。

**A260/230 低了会抑制逆转录酶**，直接卡住建库。

**RIN 看三件事** —— 18S/28S 两个峰、峰间基线平不平、<200 nt 小片段有没有堆积。

**RIN < 7 的后果** —— RNA 从 3′ 端降解，polyA 也在 3′ 端所以还能抓到，但**只覆盖 3′ 那一截、5′ 信息全丢**，还造成假差异：检出数整体偏低，看起来全都在下调。

**原核不能报 RIN**，没有 18S/28S，用 RQN 或看胶图。

**不达标怎么办** —— RIN 5–7 改 rRNA 去除建库；RIN < 5 用 FFPE 专用试剂盒且不能做精细 isoform；A260/230 低就乙醇沉淀；有 gDNA 上 DNase I。

## 10. Illumina 测序原理

### 一分钟速记

**文库** —— 片段两头接已知接头（P5 — 插入片段 — 索引 — P7），中间未知。

**上机** —— 变性成单链，P5 端和 flow cell 表面接枝的 oligo 配对。

**成簇** —— 以 oligo 为引物延伸，另一端弯下来配到旁边形成桥；**「杂交 → 延伸 → 解链」反复几十轮**，一个分子变成约 1000 拷贝。

**洗链** —— 加 NaOH 解开双链，没共价接在 oligo 上的那条被冲走，簇内只剩同向单链。

**测序** —— 循环加带荧光、可逆终止的 dNTP：接一个碱基 → 拍照 → 切掉 3′ 封闭基团 → 接下一个。

**出数据** —— 软件按颜色读碱基，同时估错判概率，写成 FASTQ 的四行。

**两种键别搞混** —— 引物和模板之间是**氢键**（可逆，NaOH 一冲就开）；延伸之后新合成的链和 oligo 之间才是**共价键**（磷酸二酯键，不可逆）。

### 文库构建

**为什么先片段化** —— 测序仪一次只读 50–250 bp。超声打断的**随机起点**才让 reads 互相重叠、拼回全长，这是覆盖度的物理来源。

**为什么会有一段 A** —— 先补平成平末端，再在 3′ 端加 A 形成 A 突出端。两个作用：配接头的 T 突出端；**防止片段自连**。

**完整结构** —— `P5 — 插入片段 — 索引 i7 — P7`。P5/P7 就是与 flow cell oligo 互补的序列，中间那段是拆混合样本用的 barcode。

### flow cell 分级

![flow cell 分级结构](/images/转录组/flowcell_hierarchy.png)

**flow cell** 是芯片本体 → **lane** 并排通道（HiSeq 8 条）→ **swath** 横向扫描带 → **tile** 更小的方块，**拍照的最小单位**。

**read 名对应** `HWI-ST177:290:C0TECACXX:1:1101:1225:2130/1`：仪器号 : 第几次运行 : flow cell 编号 : lane : tile : x : y / read1。某 tile 的 Q30 崩了，就去查那块是不是有气泡或失焦。

### 簇生成的细节

**第一步是配对不是共价** —— P5 先和互补 oligo 杂交，只是氢键，理论上能洗掉。

**延伸之后才共价** —— 以 oligo 作引物延伸，新合成的那端才**共价接在 oligo 上**。

**为什么必须扩增** —— 单个荧光基团相机拍不到，1000 拷贝同位置同色同时发光才够成像，本质是局部信号放大。

**NaOH 洗反向链** —— 高 pH 拆氢键，没锚定的那条被冲走，簇内链**同向、同位置、同序列**，否则两条链同时延伸、信号打架。用碱不用加热是因为碱不动磷酸二酯键、不伤芯片包被。

**簇密度** —— 太稀信号弱，太密相邻簇串光，HiSeq 约 800–1000 K/mm²。

![Illumina 测序六步](/images/转录组/illumina_sbs.png)

**两色荧光平台的坑** —— NovaSeq/NextSeq 上空簇两通道全黑会被判成 G，读端冒出假 polyG，`fastp --trim_poly_g` 就是切它。

## 11. 比对

给每条 read 找它在参考基因组上的来源位置。输入 `fastq.gz` 加**索引**，输出 SAM（文本）或 BAM（二进制压缩）。

**为什么要建索引** —— 3.1 Gb 配 2,300 万条 read，逐条全扫描跑不完。索引是预先算好的位置查找表。

**索引不能通用** —— hisat2 和 STAR 格式不同，换软件必须重建。

**hisat2 vs STAR** —— hisat2 省内存（人类约 8 Gb）、剪接支持好；STAR 吃内存（约 30 Gb）、快一个量级，ENCODE 推荐。内存够就 STAR。真正影响结果的是索引版本和注释版本是否一致。

**比对率低于 70%** 通常不是生物学问题，而是**物种或版本选错、接头没切、rRNA 残留**。

**BAM 三步** —— 排序（下游按坐标访问）→ 建 `.bai` 索引（随机跳区间）→ 去重（RNA-seq 一般不激进，不同转录本本来就可能共享片段）。

## 12. SAM 与 BAM

比对软件吐出来的是 SAM（文本），实际存的是 BAM（二进制压缩），**同一份数据的两张皮**，信息量一模一样。

### 头部三行

真实数据（金针菇 BEL-1，`data/real/real_head.sam`）的头部：

```
@HD	VN:1.0	SO:coordinate
@SQ	SN:CM110329.1	LN:4666720
@SQ	SN:CM110330.1	LN:4401787
...
@PG	ID:hisat2	PN:hisat2	VN:2.2.1	CL:"hisat2-align-s -p 4 -x flam -1 ... -2 ..."
@PG	ID:samtools	PN:samtools	PP:hisat2	VN:1.13	CL:samtools sort -@ 2 -o real.bam -
```

**@HD** —— 格式版本 + 排序状态。`SO:coordinate` 表示已按坐标排好，`SO:unsorted` 就是没排、不能建索引。

**@SQ** —— 每条染色体一行，`SN` 名字、`LN` 长度。12 条就是 12 个 @SQ。**BAM 记录里只存染色体的编号（第 0 条、第 1 条），名字全靠这张表反查**，所以 `samtools view` 不加 `-h` 把 @SQ 丢了，下游直接报 `no SQ lines`。

**@PG** —— 谁跑的、什么版本、完整命令行。`PP` 指向上一步。查「是不是版本不一致」就靠它。

### 11 列

拿一条真实的逐列拆：

```
A01050:811:H5GNMDSX3:4:1101:2401:6715  99  CM110329.1  487943  60  20M51N130M  =  488111  267  TGAAGACC...  FFFFFF...  AS:i:-15  NM:i:3  XS:A:+  NH:i:1
```

| 列 | 名字 | 含义 | 这条里的值 |
|---|---|---|---|
| 1 | QNAME | read 名字 | 仪器:run:flowcell:lane:tile:x:y，测序仪自动生成 |
| 2 | FLAG | 位标记 | 99 = 64+32+2+1，read1、成对、搭档在反向链 |
| 3 | RNAME | 比对到哪条染色体 | CM110329.1 |
| 4 | **POS** | 起点，**1-based** | 487943 |
| 5 | MAPQ | 比对质量 | 60 唯一；0 多重；255 不可用 |
| 6 | CIGAR | 怎么对上的 | 20M51N130M |
| 7 | RNEXT | 搭档在哪条染色体 | `=` 表示同一条 |
| 8 | PNEXT | 搭档的起点 | 488111 |
| 9 | TLEN | 插入片段长度 | 267 |
| 10 | SEQ | 碱基 | 150 个，反向链已反向互补 |
| 11 | QUAL | 质量值 | Phred+33，`F`=37，`,`=11 |

**TLEN 只看左右不看编号** —— 位置靠左那条记正数，靠右记负数，两条加起来是 0。不看坐标，看正负就知道谁在左边。

### FLAG 是位运算，不是数字

12 个开关各占一位，**可以直接相加**：

| 值 | 含义 | 值 | 含义 |
|---|---|---|---|
| 1 | 有配对 | 64 | 我是 read1 |
| 2 | 配对距离合理（proper） | 128 | 我是 read2 |
| 4 | 我自己没比上 | 256 | 次要比对（secondary） |
| 8 | 我搭档没比上 | 512 | QC 不过 |
| 16 | 我在反向链 | 1024 | PCR 重复 |
| 32 | 我搭档在反向链 | 2048 | 补充比对 |

真实数据里抓的几个：

```
137 = 128 + 8 + 1          read2、搭档没比上、成对
 69 = 64 + 4 + 1           read1、自己没比上、成对
163 = 128 + 32 + 2 + 1     read2、搭档反向、proper pair、成对
355 = 256 + 64 + 32 + 2 + 1  上一条的次要比对版本
```

所以判断「这条是否比上了」永远写 `FLAG & 4 == 0`，别背 0/16/99/147 这些具体数字。

```bash
samtools view -F 4 real.bam      # 只要比上的
samtools view -f 2 real.bam      # 只要 proper pair
samtools view -F 1024 real.bam   # 去掉重复
```

`-f` 是「必须带这个位」，`-F` 是「不能带这个位」。

### CIGAR

描述 read 的碱基怎么摊在参考上。

| 符号 | 含义 | 消耗 read | 消耗参考 |
|---|---|---|---|
| M | 匹配或错配 | 是 | 是 |
| = | 完全匹配 | 是 | 是 |
| X | 完全错配 | 是 | 是 |
| I | read 多出碱基 | 是 | 否 |
| D | 参考多出碱基 | 否 | 是 |
| **N** | 跳过参考（内含子） | 否 | 是 |
| S | 软剪切，序列保留 | 是 | 否 |
| H | 硬剪切，序列不保留 | 否 | 否 |
| P | padding，占位 | 否 | 否 |

**I 和 D 别记反** —— I 是 read 有、参考没有（Insertion）；D 是参考有、read 没有（Deletion）。看第 10 列长度就能验证：带 I 的 read 比参考覆盖区长，带 D 的短。

真实 RNA-seq 数据的 CIGAR 符号统计（金针菇 20,079 条记录）：

```
26598 M     匹配/错配
 9838 N     跨内含子   ← 转录组特有，模拟数据里不会有
 2739 S     软剪切     ← 接头残留、低质量尾巴
  144 D     缺失
  100 I     插入
```

**跨内含子那条怎么读**：`20M51N130M` —— 前 20 个碱基对上 487943 起的 20 个位置，跳过参考的 51 个碱基（内含子），剩下 130 个接着对上。20+130=150，正好一条 read。末尾 `XS:A:+` 是 hisat2 标出的剪接位点方向。

最花的一条是 `26M53N25M55N36M49N22M52N28M53N13M`，横跨 6 个外显子、5 个内含子。

### TAG 标签

第 12 列往后是 `名:类型:值`，常见的：

**AS** 比对得分，越高越好
**NM** 编辑距离，错配 + indel 总数
**MD** 错配详情，`MD:Z:85C23C5C34` 表示 85 匹配、参考是 C、23 匹配、参考是 C……
**NH** 这条 read 一共能比对到几个位置
**XS** hisat2 特有，剪接位点在正链还是负链（`+` / `-`）
**YT** hisat2 特有，配对状态（`CP` 正常配对、`UP` 都比不上）

### BAM 那层

BAM = 二进制编码 + BGZF 压缩，省两笔钱。实测（同一份 323 条记录）：

```
sample.sam         133,638 字节   纯文本
sample.rawbam      102,223 字节   二进制不压缩   → 省 24%
sample.bam          18,938 字节   BGZF 压缩      → 再省 81%
```

**大头是压缩不是编码**。二进制只是把「12」这种两位字符换成 4 字节整数，真正省下来的是 BGZF。

**BGZF 头**：`1f 8b 08 04 ... 42 43 02 00`，前两字节 `1f 8b` 是 gzip，中间的 `BC` 就是 BGZF 标记。所以 BAM 能被 zcat 打开，只是出来二进制乱码。

**POS 变 0-based**：SAM 写 `2680031`（7 个字符），BAM 存 `de e4 28 00`（4 字节小端 = 2680030）。差 1 就是这个原因。

**为什么用定长整数**：不用分隔符、memcpy 就能读出、每条记录头长度固定可以算偏移量（随机访问的前提）。代价是 POS 上限 21 亿（int32）——人类 chr1 才 2.49 亿，够用；超长拼接组装会溢出。

### 转换命令

```bash
# BAM → SAM（文本，能打开看）
samtools view -h real.bam > real.sam

# SAM → BAM（二进制，省空间）
samtools view -b real.sam > real.bam

# 排序（比对结果默认无序，下游都要求有序）
samtools sort -@ 4 -o sorted.bam real.bam

# 建索引（不建没法随机访问）
samtools index sorted.bam

# BAM → FASTQ（想重跑比对）
samtools fastq -1 R1.fq.gz -2 R2.fq.gz real.bam
```

**`-h` 不能省** —— 省了头就丢，后面 samtools 报 `no SQ lines`。

**管道里用 `-u`**（输出不压缩的 BAM），省一次压缩解压：

```bash
hisat2 -x flam -1 R1.fq.gz -2 R2.fq.gz | samtools sort -@ 4 -o real.bam -
```

末尾 `-` 表示从标准输入读。

**sort 必须在 index 之前**，顺序反了直接报错：

```
[E::hts_idx_push] Unsorted positions on sequence #1: 487943 followed by 474196
```

这两个数字是我们这批数据真跑出来的 —— 487943 后面跟了 474196，坐标往回退，说明没排序。

一句话记：**view 换格式，sort 排顺序，index 建索引**。

### 真实数据实证

`data/real/` 里是一份完整真实数据：从自己 E 盘的金针菇 clean.fq.gz 截前 1 万对 read，比对到 NCBI 金针菇参考基因组（Flammulina filiformis Jin13，12 条染色体，37.6 Mb）。

```
10000 (100.00%) were paired
  7260 (72.60%) aligned concordantly exactly 1 time
    22 (0.22%) aligned concordantly >1 times
  2718 pairs aligned concordantly 0 times
82.19% overall alignment rate
```

```
20079 total      ← 20000 primary + 79 secondary
16516 mapped (82.26%)
14564 properly paired (72.82%)
 1713 singletons (8.56%)     ← 只有一条比上
  102 配对跨不同染色体         ← 嵌合转录本或组装错误，真实数据躲不掉
```

**真实数据不会 100% 比上**。那 18% 没比上的，可能是 rRNA、未注释的新转录本、测序错误攒多了。面试问「比对率多少正常」，答 80% 以上算好、低于 70% 先怀疑物种或版本选错。

| 文件 | 大小 | 用途 |
|---|---|---|
| real.bam + .bai | 1.5 MB + 43 KB | 直接上服务器看 |
| real_head.sam | 234 KB | 前 504 条，记事本可开 |
| BEL-1_sub_R1/R2.fq.gz | 各 877 KB | 原始 read，可自己重跑 |
| genome.fna | 37.6 MB | 参考基因组 |

## 13. 批次效应检测

**检查每次都做，校正有条件才做**。

**检查三步** —— VST 变换（只用于可视化，不能跑差异分析）→ PCA → 按 batch、group、RIN、深度分别着色，再把 PC 和这几列做相关。

**判读** —— 同批次聚在一起、同组反而分开，就是批次盖过生物学信号；同组聚在一起就是影响可忽略；PC1 跟 RIN 相关最强，说明问题在 RNA 质量不在批次。

**校正三条门槛** —— 有批次变量 + 与分组交叉 + PCA 看得出效应。做法写进 design：`design = ~ batch + condition`，数据本身不动。完全混杂（对照组全在一批、处理组全在另一批）不可校正，只能重做。需要统一矩阵做聚类热图时才用 ComBat-seq。

**这套数据** —— 12 个样本单批次产出，无批次变量，不校正但 PCA 照做；真正的协变量是细胞系，`design = ~ cell_line + condition`。

**面试说法** —— 「单批次产出，没有可分离的批次变量，所以未做校正；这是研究限制，结论需独立批次验证。」

## 14. 从 BAM 到差异基因：count 矩阵与图

### 14.1 featureCounts 数 count

```bash
featureCounts -p -T 8 -s 2 -a genome.gtf -o counts.txt \
  BEL-1.bam BEL-2.bam BEL-3.bam BYF-1.bam ...
```

| 参数 | 含义 |
|---|---|
| `-p` | 双端数据（每对 read 算一次，不重复计） |
| `-T` | 线程数 |
| `-s` | 链特异性：0 无 / 1 正链 / 2 反链。dUTP 建库常用 2 |
| `-a` | GTF 注释文件 |
| `-t` / `-g` | 默认 `-t exon -g gene_id`，即按外显子归属到基因 |

输出 `counts.txt`：第 1 列 `Geneid`、第 5 列 `Length`，其后每样本一列。

**count 只是「有多少 read 落在这个基因上」**，不是表达量。TPM/FPKM 才是归一化后的表达量。DESeq2 要喂**原始 count**，喂 TPM 进去结果全错。

**同类工具区别** —— featureCounts 数 read 落在哪个基因；Salmon/kallisto 估转录本丰度（伪比对，不比对，输出 TPM 不是 count）；HTSeq-count 慢；STAR `--quantMode GeneCounts` 顺带数。

### 14.2 DESeq2 三步

```r
dds <- DESeqDataSetFromMatrix(countData = counts, colData = coldata,
                              design = ~ cell_line + condition)
dds <- DESeq(dds)
res <- results(dds, contrast = c("condition", "NS", "NN"), alpha = 0.05)
```

`DESeq()` 内部依次做：`estimateSizeFactors`（文库深度归一化）→ `estimateDispersions`（离散度）→ `nbinomWaldTest`（负二项 Wald 检验）。

**为什么用 DESeq2 而不是 limma** —— 原始 count、小样本（n=3）用负二项分布；limma-voom 适合大样本。

### 14.3 阈值

| 阈值 | 取值 | 管什么 |
|---|---|---|
| `padj` | < 0.05 | 假阳性率（BH 校正后的 FDR） |
| `\|log2FoldChange\|` | ≥ 1 | 效应量，即 2 倍变化 |
| `baseMean` | 视情况 | 滤掉极低表达基因 |

**预过滤** —— 至少 3 个样本 count ≥ 10。3 正是最小分组的样本数，再低就没有统计意义。

**两个阈值管两件事**：`padj` 管「是不是真的」，`|log2FC|` 管「变化够不够大」。只卡 padj 会捞出一堆变化 1.1 倍的噪音。

### 14.4 常用图

| 图 | 输入 | 看什么 | 坑 |
|---|---|---|---|
| 火山图 | `log2FoldChange` + `padj` | 显著基因整体分布 | 只标 top 基因，别全标 |
| MA 图 | `baseMean` + `log2FoldChange` | 差异是否被低表达噪声驱动 | `baseMean=0` 要先滤掉 |
| 差异基因热图 | **VST/rlog 值** | 基因表达模式 | **z-score 必须沿行（axis=1）** |
| 样本 PCA | VST，只取前 500 高变基因 | 批次、离群样本 | 只能看批次，**不能证明组间显著** |
| 富集气泡图 | `p.adjust` + `gene_ratio` + `count` | 富集通路 | 用 `p.adjust` 不是 `pvalue` |

画法与 Nature 规格（90/180 mm 宽、300 dpi 以上、字号 5–7 pt）见 [figures/绘图规范.md](figures/绘图规范.md)，可运行代码见 [figures/rnaseq_plots.py](figures/rnaseq_plots.py)。

**VST 只用于可视化**（PCA、热图、聚类），不能拿去跑差异分析。

### 14.5 我的项目数字

| 阶段 | 基因数 |
|---|---|
| 原始基因 | 62,870 |
| 过滤后 | 46,050 |
| 保留用于分析 | 16,820 |

差异基因：NS_vs_NN 4,346 个、CS_vs_CN 1,230 个。

**面试说法** —— 「从 6.3 万个基因过滤到 1.7 万个，用 DESeq2 做差异分析，padj < 0.05 且 |log2FC| ≥ 1。VST 只用于 PCA 和热图。n=3 只能做筛选，不能下结论。」

## 15. 机器学习评估：图与可复现代码

差异分析回答「哪些基因变了」，机器学习回答「能不能用这些基因预测表型」。后者在面试里更常被追问，因为**做错的方式比做对的方式多**。

### 15.1 转录组 ML 通常在做什么

| 任务 | 输入 | 输出 | 典型指标 |
|---|---|---|---|
| 二分类（敏感/耐药、复发/不复发） | 基因表达矩阵 | 0/1 | ROC-AUC、PR-AUC |
| 多分类（分子分型） | 基因表达矩阵 | 多个类别 | macro ROC-AUC、log loss |
| 生存预测 | 表达 + 临床 | 风险评分 | C-index、时间依赖 AUC |
| 特征筛选（生物标志物） | 表达矩阵 | 基因列表 | 稳定性、top-k 命中 |

表达矩阵的典型形状是 **基因数远大于样本数**（p ≫ n）。人类转录组两万多基因，临床队列几十到几百例。这个形状决定了后面所有坑。

### 15.2 最大的坑：特征选择泄漏

**先在全数据上筛基因，再做交叉验证 —— 这是泄漏。**

筛基因这一步用到了标签，测试折的标签也参与其中，于是测试折不再是「没见过的数据」，AUC 会虚高。

正确做法：

```python
def select_features(Xtr, ytr, k=60):
    """单变量筛选：按 |Pearson 相关| 取前 k 个基因。只用训练折数据。"""
    yc = ytr - ytr.mean()
    Xc = Xtr - Xtr.mean(axis=0)
    num = np.abs((Xc * yc[:, None]).sum(axis=0))
    den = np.sqrt((Xc ** 2).sum(axis=0)) * np.sqrt((yc ** 2).sum()) + 1e-12
    return np.argsort(-(num / den))[:k]
```

调用时**每个训练折内部重算一次**，测试折只被动接受筛出来的基因：

```python
sel = select_features(X[train], y[train])      # 只看训练折
w   = fit_logreg(X[train][:, sel], y[train], C)
oof[test] = predict_prob(X[test][:, sel], w)   # 测试折只做预测
```

**实测对照**（同一份数据、同样 5 折、同样 C=1.0，只改筛选的位置）：

| 做法 | ROC-AUC |
|---|---|
| 每个训练折内部筛（正确） | 0.887 |
| 先在全数据上筛，再做 5 折 CV（泄漏） | 0.950 |
| 差值 | **+0.062** |

多出来的 0.062 不是模型变好了，是测试折的标签提前泄露给了筛选步骤。全数据筛选命中了 29/40 个真信号，折内筛选每折只能看到 4/5 的样本，命中数自然更少 —— **这正是它该有的样子**。

### 15.3 嵌套交叉验证

外层折用来估计泛化性能，内层折用来选超参。**如果用同一批折既选超参又报性能，报出来的数字是乐观的**。

本节脚本采用的协议对齐 TabBioMed（2026）公开的做法：

| 环节 | 设置 |
|---|---|
| 外层折 | 5 |
| 内层折 | 3（类别或分组支持不足时降到 2） |
| 划分比例 | 训练 ≈ 70% / 验证 ≈ 10% / 测试 ≈ 20% |
| 选超参 | 内层平均验证分数最高者 |
| 最终拟合 | 选定配置后在训练+验证合并数据上重拟合 |

```python
for k in range(5):                       # 外层
    test  = folds[k]
    train = np.concatenate([folds[j] for j in range(5) if j != k])
    for C in (0.01, 0.1, 1.0, 10.0):     # 内层选 C
        aucs = [...]                      # 3 个内层折的平均验证 AUC
    best = Cs[int(np.argmax(scores))]
    sel  = select_features(X[train], y[train])
    w    = fit_logreg(X[train][:, sel], y[train], best)
    oof[test] = predict_prob(X[test][:, sel], w)
```

**跨折稳定性**也要看。如果五个折筛出来的基因几乎不重叠，说明这个数据集里根本没有稳定信号，AUC 再高也白搭。

### 15.4 指标：光看 AUC 不够

ROC-AUC 只衡量**排序能力**，不衡量**概率准不准**。

| 指标 | 方向 | 说明 |
|---|---|---|
| ROC-AUC | 越高越好 | 排序能力；类别均衡时够用 |
| PR-AUC（average precision） | 越高越好 | 类别不平衡时比 ROC-AUC 更有信息量 |
| Brier score | 越低越好 | 严格恰当评分规则，同时惩罚区分度与校准 |
| ECE | 越低越好 | 校准的描述性估计，预测概率与实际频率的加权偏差 |
| log loss | 越低越好 | 严格恰当评分规则 |

TabBioMed 附录 H 的原话：ROC-AUC 主要衡量区分能力，并不直接评估预测概率的质量。所以补上 PR-AUC、Brier 和 ECE。

**什么时候该看 PR-AUC** —— 阳性率很低时（比如耐药样本只占 8%）。ROC-AUC 在这种情况下看起来仍然很高，因为假阳性被大量真阴性稀释了。

### 15.5 六张评估图

| 图 | 看什么 | 判据 |
|---|---|---|
| ROC 曲线 | 区分能力 | 曲线越靠左上越好；AUC 写在图例里 |
| PR 曲线 | 不平衡下的表现 | 必须画阳性率基线，否则看不出好坏 |
| 校准曲线 | 概率准不准 | 点贴对角线 = 预测 0.7 时真有 70% 阳性 |
| 混淆矩阵 | 错在哪一类 | 二分类看假阳性/假阴性谁多；阈值要写出来 |
| 特征重要性 | 模型靠什么 | 有真值时标出命中；没有真值只能看稳定性 |
| 学习曲线 | 样本够不够 | 还在上升 = 加样本有用；已平台 = 加样本没用 |

![ROC 曲线](/images/转录组/ml_roc.png)

![特征重要性](/images/转录组/ml_importance.png)

![学习曲线](/images/转录组/ml_learning.png)

学习曲线在 80% 训练量处已平台，说明这类数据加到 600 例就够，再往上收益很小 —— 这是判断「要不要继续收样本」的直接依据。

### 15.6 可复现脚本与实测输出

脚本：[figures/ml_demo.py](figures/ml_demo.py)，只依赖 numpy / scipy / pandas / matplotlib（本机未装 sklearn），逻辑回归用 `scipy.optimize.minimize` 手写。

```bash
cd figures
python ml_demo.py        # 输出 out/ml_*.png、out/ml_*.svg、out/ml_metrics.json
```

**数据是确定性生成的 mock（`SEED = 20261215`），不是真实分析结果。** 换真实数据时把 `make_data()` 换成读 count 矩阵和样本表即可，其余不动。

实测输出（Python 3.13.1 / numpy 2.2.3 / scipy 1.18.1 / pandas 3.1.1 / matplotlib 3.10.1）：

| 项 | 值 |
|---|---|
| 样本 × 基因 | 600 × 1000 |
| 真信号基因 | 40 |
| 折内筛选 top-k | 60 |
| 阳性率 | 0.477 |
| 各折选中的 C | 1.0 / 0.1 / 1.0 / 0.1 / 0.1 |
| ROC-AUC | 0.875 |
| PR-AUC | 0.869 |
| Brier | 0.147 |
| ECE | 0.055 |
| 混淆矩阵（阈值 0.5） | [[258, 56], [69, 217]] |
| 五折都出现的特征 | 27 |
| 系数 top20 中真信号 | 20 / 20 |
| 学习曲线（20→100%） | 0.619 / 0.659 / 0.771 / 0.875 / 0.877 |

**一个能直接讲的数字** —— 用真系数打分（oracle）AUC 是 0.992，只用 30 个真信号基因建模是 0.973，而折内筛选后是 0.875。差出来的部分就是「筛基因」这一步的代价，不是模型不行。

### 15.7 混杂：模型学到的可能不是生物学

2026 年有一篇专门讲这件事的论文提出术语 **source-nested label confounding**（来源嵌套的标签混杂）：标签嵌套在数据来源里，模型只要认出「这批数据来自哪个中心/哪台仪器/哪个品系」就能预测对，跟真正的表型无关。

模型能利用的四类信号：

1. **技术采集** —— 扫描仪/平台、实验协议、重建方法、固定方式、批次、操作员
2. **研究设计** —— 样本怎么被选进来（菌落、等位基因构建、处理组，或临床队列的招募点）
3. **生物学背景** —— 遗传背景（鼠品系、人祖先）、性别、年龄、合子型。是生物学变量，但**不是标签所指的那个**
4. 真正的目标表型

原话：有效的评估必须在**同一来源、同一背景**的样本内部衡量性能；因为多数标签嵌套在来源里，标准准确率指标无法把目标表型和来源分开。

那篇论文的实例：5,814 个小鼠颅骨 micro-CT，来自 23 个研究。二分类准确率 0.872、ROC-AUC 0.927，16 类基因标签 top-1 准确率 0.848 —— 但「研究 + 遗传背景」这两个变量单独就能复现大部分预测。

**转录组里的对应做法**：跨中心数据合并建模时，评估要按中心分层报告；批次与分组完全交叉时（如我那个 12 样本项目，每组 3 重复跑在同一批），批次效应和组间差异分不开，**要么不做批次校正并在文档写明限制，要么补实验**。

### 15.8 面试怎么答

**问：为什么不用全基因直接建模？**
答：p 远大于 n，两万基因几十个样本，直接拟合必然过拟合。先用差异分析或单变量筛选把维度降到几十，再建模。

**问：筛基因在交叉验证之前做还是之后做？**
答：之后，在每个训练折内部做。先筛再 CV 等于让测试折的标签参与了训练，AUC 会虚高。

**问：AUC 0.87 算好吗？**
答：要看跟什么比。如果只用「来源/批次」这类混杂变量就能做到 0.9，那 0.87 说明模型学到的多半不是生物学。要按中心分层评估，还要看 PR-AUC、Brier 和 ECE —— AUC 只管排序，不管概率准不准。

**问：怎么判断样本量够不够？**
答：画学习曲线。还在上升就是样本不够，已经平台就是加样本没用。我这组数据在 80% 训练量处就平台了。

**问：特征稳定性怎么保证？**
答：看五个折筛出来的基因交集。交集大说明信号稳定；交集很小说明数据集里没有稳定信号，AUC 再高也不能往下走。

## 16. 论文里的图到底长什么样（真实原图）

14.4 只列了五张基础图型。下面全部是 **2025 年开放获取论文的原图**，不是我画的——出处标在每张下面。

### 16.1 质控与定量

![Fig 2 质控与定量](/images/转录组/DE_Fig2.webp)

出处：BMC Genomics 2025, Fig 2 —《Differential roles of coding and non-coding transcripts in obesity》，DOI [10.1186/s12864-025-12380-5](https://doi.org/10.1186/s12864-025-12380-5)，PMC12752347

A 比对率与编码/非编码占比的堆积柱状图（数字直接写在色块里）；B 四组的表达量箱线图；C、D 编码和非编码基因的表达密度图。

**这篇把质控图放进了正文 Fig 2。**所以「质控图不进论文」这种一刀切的说法是错的——放不放看期刊和文章类型，BMC 系列常放。

### 16.2 PCA 与火山图

![Fig 3 PCA 与火山图](/images/转录组/DE_Fig3.webp)

出处：同上，Fig 3

A/B 编码和非编码分别做 PCA，样本名直接标在点上；C 方差贡献柱状图；D/E 火山图；F 上下调基因里 mapped/unmapped 的水平堆积条；G 两条转录本的序列比对。

**注意 D/E 的纵轴是 -log10(P-Value)，不是 padj**，图例里写死 Up / Down / No change 的基因数。这篇正文用原始 P 值，但很多期刊要求 padj，面试时可以说「看期刊要求，多数用 padj」。

### 16.3 热图与 qPCR 验证

![Fig 4 热图与验证](/images/转录组/DE_Fig4.webp)

出处：同上，Fig 4

A/B 差异 mRNA 和 lncRNA 的热图，行聚类，色标写明 Z-score −2 到 2，组名标在热图下方；C/D 两个基因的 qPCR 验证柱状图，ddCt 归一化，带误差棒和 p 值。

**论文里热图几乎都配一个 qPCR 或单基因柱状图做验证**，单独一张热图说服力不够。

### 16.4 富集与 GSEA

![Fig 5 富集与 GSEA](/images/转录组/DE_Fig5.webp)

出处：同上，Fig 5

A GO 条形图、B KEGG 条形图，横轴 -log10(P-value)，颜色映射同一个变量（红高蓝低）；C、D 是完整的 GSEA 三段式——ES 曲线 + barcode（命中基因位置）+ ranked list metric 曲线。

**GSEA 的三段缺一不可**：只画 ES 曲线不画 barcode，看不出富集是集中在头部还是尾部。

### 16.5 可变剪接

**① 五类剪接事件机制（面试必考）**

![五类剪接事件机制](/images/转录组/AS_mechanism.jpg)

出处：WIREs RNA 2025, FIGURE 1 —《Comprehensive Overview of Computational Tools for Alternative Splicing Analysis》，DOI [10.1002/wrna.70030](https://doi.org/10.1002/wrna.70030)，PMC12669084

外显子跳跃/包含（SE）、内含子保留（RI）、3′ 剪接位点（A3SS）、5′ 剪接位点（A5SS）、互斥外显子（MXE）。rMATS 输出的就是这五类。

**② 剪接事件数量统计**

![剪接事件统计](/images/转录组/AS_events.jpg)

出处：BMC Cancer 2025, Fig 3 —《Alternative splicing patterns in genetic subtypes of diffuse large B-cell lymphoma》，DOI [10.1186/s12885-025-14967-3](https://doi.org/10.1186/s12885-025-14967-3)，PMC12750866

A 五类事件按亚型（这里正好五个）的堆积柱状图，色块里写数字；B 剪接事件的 PCA。

**③ isoform 使用比例**

![isoform 使用比例](/images/转录组/AS_isoform_usage.jpg)

出处：同上，Fig 4

纵轴是每个转录本的使用比例（PSI），横轴是转录本 ID，粉色是目标亚型、灰色是其余，三角标 canonical isoform，星号标显著差异。这张图是用来讲「某个基因在两组里用的是不同的转录本」。

**④ 分析流程**

![剪接分析流程](/images/转录组/AS_workflow.jpg)

出处：WIREs RNA 2025, FIGURE 2

### 16.6 新转录本

**① 结构分类**

![新转录本结构分类](/images/转录组/novel_struct_class.jpg)

出处：DNA Res 2025, Fig 3 —《Full-length hybrid transcriptome of the olfactory rosette in Senegalese sole》，DOI [10.1093/dnares/dsaf028](https://doi.org/10.1093/dnares/dsaf028)，PMC12666390

a 五类结构定义示意；b 占比饼图（FSM 59.4% / NNC 19.6% / NIC 8.2% / ISM 8% / Intergenic 4.7%）；c 转录本长度分布；d 外显子数分布。

**新转录本报的是这五类占比**，面试常问「怎么证明你找到的是新转录本」——答案就是 SQANTI3 的结构分类 + FSM/ISM/NIC/NNC 的比例。

| 类别 | 含义 |
|---|---|
| FSM | Full Splice Match，与参考转录本外显子结构完全一致 |
| ISM | Incomplete Splice Match，部分匹配 |
| NIC | Novel In Combination，已知外显子的新组合 |
| NNC | Novel Not in Catalog，至少含一个新外显子 |
| Intergenic | 基因间区，完全不在注释范围内 |

**② 与已知数据集比较**

![韦恩图](/images/转录组/novel_venn.jpg)

出处：同上，Fig 5

### 16.7 修正后的图型分类

| 类别 | 图 |
|---|---|
| 正文常放 | 质控汇总（比对率/占比）、PCA、火山图、差异热图、GO/KEGG 条形图、GSEA、qPCR 验证 |
| 正文视文章而定 | 剪接事件统计、isoform 使用比例、新转录本结构分类、韦恩图、表达量密度图与箱线图 |
| 补充材料 | 样本相关性热图、样本聚类树、完整富集表、WGCNA 三件套 |
| 我那 25 张图的位置 | 分析过程自检 + 上述图型的可运行模板 |

### 16.8 我的代码在哪

| 文件 | 内容 |
|---|---|
| [figures/plots_flow.py](figures/plots_flow.py) | 流程图全部函数（质控 → 富集 → GSEA） |
| [figures/plots_net.py](figures/plots_net.py) | 时序、WGCNA、共表达网络 |
| [figures/rnaseq_plots.py](figures/rnaseq_plots.py) | 火山 / MA / 热图 / PCA / 气泡的基础版 |
| [figures/ml_demo.py](figures/ml_demo.py) | 机器学习七图 + 指标 JSON |
| [figures/mock_all.py](figures/mock_all.py) | 25 张流程图的自检脚本 |
| [figures/refs/](figures/refs/) | 本文引用的 10 张论文原图 |
| [figures/绘图规范.md](figures/绘图规范.md) | Nature 规格（90/180 mm 宽、300 dpi、字号 5–7 pt） |

```bash
cd 生信面试真题/项目复习/figures
python mock_all.py    # 25 张流程图 -> out/flow_*.png, out/net_*.png
python ml_demo.py    # 机器学习七图 + out/ml_metrics.json
```

**全部是确定性 mock 数据**（`SEED = 20261215`），只依赖 numpy / pandas / scipy / matplotlib。

**画图最常踩的三个坑**：

1. **热图 z-score 沿错轴** —— 必须沿行（每个基因在自己样本间标准化）。
2. **相关性矩阵方向搞反** —— pandas 的 `.corr()` 按列求相关，要「样本 × 样本」就得传基因 × 样本的矩阵。
3. **boxplot 的 x 轴标签** —— boxplot 会留下固定标签格式化器，位置和标签要一起设。
