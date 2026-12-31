# 创想社 CIS · 跨社交圈协作信任量化平台

> 面向大学生跨专业协作的四维声誉模型与全栈实现，校级大学生创新创业训练计划项目，拟参加 2027 年 3 月市级答辩

当协作发生在彼此没有既有社交关系的同学之间，一次性互评难以稳定刻画可信度。本项目把「过程 + 结果」拆成可计算的四个维度，并将核心算法下沉到 PostgreSQL 触发器，使任务、互评、日志、凭证等任意写入都能在行级安全（RLS）约束下自动、原子地重算声誉分。

## 核心设计

### 四维声誉模型

| 维度 | 含义 | 计算要点 |
|---|---|---|
| **E\*** 评价信誉 | 沟通 / 工作 / 协作的跨项目评价 | 每项目内对 C/W/R 做去极值平均，再跨项目加权 `0.34·v_c + 0.29·v_w + 0.37·v_r`，归一化到 0–100；任一维度缺失返回 `NULL` 而非补零 |
| **B\*** 行为信誉 | 履约与持续投入 | `clamp(100·完成率 − 10·去极值迟交天数 + 20·连续打卡, 0, 100)` |
| **S\*** 稳定性 | 跨项目评价一致性 | `100·(1 − min(样本方差 / 4.0, 1))`，仅一个项目时不评分 |
| **O** 成果信誉 | 经审核的成果存证数 | `evidence.status = 'approved'` 计数，存证带 SHA-256 摘要 |

### 工程取舍

- **算法放在数据库侧，不放应用层**：任务、互评、结项评价、日志、凭证五类写入都会改变声誉，`recompute_user_reputation(uuid)` 以 `SECURITY DEFINER` 执行并撤销直接 RPC 权限，由触发器调用，保证绕过前端接口的写也无法造成分数不一致。
- **RLS 作为数据访问边界**：评价、日志、群聊、协议、举报等表按项目成员 / 本人 / 管理员分级授权，敏感操作通过受控函数完成，前端不持有绕过 RLS 的能力。
- **争议可审计、可撤销**：举报通过后给双方插入 `dispute_marks`，管理员撤销时置 `revoked` 并保留 `revoked_at`，不做物理删除。
- **容错与实时**：Supabase 客户端全局单例（`getSession` 只调一次）、路由级懒加载、SDK 调用统一经 `withTimeout` + `withRetry` 封装，聊天与事件通过 Realtime 订阅。

## 技术栈

React 19.2 + Vite 7.2 + React Router 7.9 · Supabase（PostgreSQL 17.6 / Auth / PostgREST / RLS / Realtime）· `@supabase/supabase-js` v2 · Python（稳定性阈值穷举实验）

## 目录结构

```
.
├── src/                     # React 前端（app / components / pages / hooks / context / utils）
│   └── config/supabase-config.js  # 从环境变量读取客户端配置
├── supabase/migrations/     # 15 个按日期命名的幂等 SQL 迁移（表、RLS、函数、触发器）
├── analysis/                # 126 种评分组合的稳定性阈值穷举脚本与计算结果
├── figures/                 # 模型图与阈值折线图、典型样本预期范围对照图
├── scripts/                 # 部署与工具脚本
└── docs/                    # 技术说明文档、稳定性分析说明
```

## 快速开始

```bash
npm install
cp .env.example .env.local   # 填入你自己的 Supabase 项目 URL 与 anon key
npm run dev                  # http://localhost:3000
```

按日期顺序应用 `supabase/migrations/*.sql` 到你的 Supabase 项目；环境变量说明见 `.env.example`，完整架构与表结构见 `docs/TECHNICAL_SPEC.md`。

复现稳定性阈值实验：

```bash
python analysis/stability_sweep.py
```

## 阈值为什么取 4.0

对五个 1–5 分维度的无序组合共 126 种做全穷举，用 10 组典型样本的定性预期区间校验四个候选阈值，结果见 `docs/STABILITY_ANALYSIS.md`：阈值 2.0 虽 10/10 落入预期区间，但有 47/126 种组合被压到 0 分，区分度严重损失；4.0 在保持 9/10 符合预期的同时只将 5 种组合压到 0，产生 24 个不同分值，是「符合直觉」与「保留区分度」之间的平衡点。

## 隐私声明

本仓库为公开脱敏版本：不含 `.env.local`、真实 Supabase 实例地址与密钥、测试账号迁移、真实用户数据、演示种子数据与访谈材料。数据库迁移脚本仅含结构、函数、触发器与 RLS 策略；`analysis/` 中的评测数据为合成评分组合。
