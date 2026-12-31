<!-- Page 1 -->

# 创想社CIS技术说明文档

# 创想社 CIS · 技术说明文档

## 技术栈、架构、数据库、算法、认证与授权的纯技术说明。

# 1. 技术栈

类别 技术 版本/说明

### 前端框架 React 19.2.0

构建工具 Vite 7.2.4(dev 端口 3000 )

### 路由 React Router DOM 7.9.6(路由级懒加载)

后端服务 Supabase(BaaS) PostgreSQL 17 + Auth + RLS + Realtime

### 数据库 PostgreSQL 17.6(通过 Supabase 托管)

JS SDK @supabase/supabase-js v2

认证方式 Magic Link(无密码)+ 密码兜底 signInWithOtp / signInWithPassword

# 2. 项目结构

cis/ ├── src/ │ ├── app/App.jsx # 路由表 + 布局 + 登录守卫(RequireAuth) │ ├── components/ │ │ ├── layout/ # Header、Footer、ErrorBoundary │ │ ├── features/ # AgreementSign、ReputationPanel、ProjectCard、ProjectStatusManager │ │ └── ui/ # AuthDialog、ContactWithSafety、TagInput │ ├── config/supabase-config.js # Supabase 客户端初始化(单例) │ ├── context/SupabaseContext.jsx # 全局 auth 状态 + 客户端单例 + 自动建档 │ ├── hooks/ # useSupabase、useProjects、useProfiles、useTasks、 │ │ # useProjectMembers、useMyProfile、useStorage │ ├── pages/ # 各路由页面 │ ├── utils/ # matching、sha256、withRetry、withTimeout、storage │ └── styles/ # index.css、project.css ├── supabase/ │ ├── migrations/ # 数据库迁移(日期命名,幂等) │ └── seed\_demo.sql # 演示种子数据 ├── vite.config.js ├── index.html └── package.json

# 3. 系统架构

浏览器(React SPA) │ supabase-js (anon key)

▼ Supabase ├── Auth —— 邮箱魔法链接 / 密码登录、JWT 会话 ├── PostgREST —— 自动 REST API(受 RLS 约束) ├── PostgreSQL—— 表、触发器、SECURITY DEFINER 函数 └── Realtime —— postgres\_changes 订阅(聊天/事件/任务实时)

## 关键设计点:

### 前端无自建后端,全部通过 Supabase SDK 直连;业务逻辑下沉到数据库函数/触发器。

### Supabase 客户端全局单例( SupabaseContext ), getSession 只调一次,避免多实例竞态。

### 数据访问安全由 RLS(行级安全) 保证,敏感操作由 SECURITY DEFINER 函数 以 owner 身份执行。

### 创想社CIS技术说明档 1


<!-- Page 2 -->

# 4. 数据库设计

## 4.1 表清单

表 说明 关键约束

profiles 用户档案 + 四维

### 声誉

user\_id PK; is\_admin ; rep\_eval/rep\_behavior/rep\_stability/rep\_outcome/rep\_updated\_at

projects 项目 owner\_id → auth.users ; has\_prize ; prize\_allocation ; status

project\_members 项目成员 UNIQUE(project\_id, user\_id) ; role ∈ {owner, member}

project\_applications 加入申请 UNIQUE(project\_id, user\_id) ; status ∈ {pending, accepted, rejected}

tasks 任务 status ∈ {todo, in\_progress, review, completed, cancelled} ; assignee\_id → auth.users

task\_reviews 任务互评 UNIQUE(task\_id, reviewer\_id) ; c/w/d ∈ 1..5 (w 可空); reviewer ≠ reviewee

completion\_reviews 结项评价 UNIQUE(project\_id, reviewer\_id) ; w\_score ∈ 1..5

evidence 成果凭证 status ∈ {pending, approved, rejected} ; sha256 存证

project\_diary 项目日志 diary\_date DATE ; created\_by

project\_messages 群聊消息 to\_user 可空(null=群聊)

project\_events 日历事件 visible\_to\_all

project\_agreements 协议签署 UNIQUE(project\_id, user\_id) ; agreement\_version ; signed\_at

prize\_signatures 奖金分配签署 project\_id, user\_id

reports 举报 type ∈ {plagiarism, fraud, prize, misconduct, illegal, other} ; status ∈

{pending, marked, rejected, resolved} ; reporter ≠ reported

dispute\_marks 争议标记 UNIQUE(report\_id, user\_id) ; status ∈ {active, revoked} ; revoked\_at

appeals 上诉通道 type 枚举放宽; user\_id, email, subject, content

## 4.2 函数(SECURITY DEFINER)

函数 签名 说明

recompute\_user\_reputation (uuid) 重算四维,已 REVOKE 直接 RPC(仅触发器

### 调用)

\_rep\_trimmed\_avg (numeric\[\], int) 去极值平均(≥min\_trim 去 1 大 1 小)

review\_report (uuid, boolean, text) 管理员审查举报(通过→标记双方/驳回)

resolve\_report (uuid) 管理员撤销标记(→revoked,留痕)

accept\_application / reject\_application (uuid) 负责人处理申请

is\_admin () profiles.is\_admin 判断

get\_admin\_stats () 管理页统计(绕过 RLS)

archive\_inactive\_projects / get\_projects\_needing\_reminder () 项目归档/提醒

## 4.3 触发器

触发器 时机 作用

on\_project\_created\_add\_owner projects AFTER INSERT 负责人自动进 project\_members

tasks\_recompute tasks 增删改 重算 assignee\_id 四维

task\_reviews\_recompute task\_reviews 增删改 重算 reviewee\_id 四维

completion\_recompute completion\_reviews 增删改 重算 reviewee\_id 四维

diary\_recompute project\_diary 增删改 重算 created\_by 四维

创想社CIS技术说明档 2


<!-- Page 3 -->

触发器 时机 作用

evidence\_recompute evidence 增删改 重算 user\_id 四维

on\_projects\_update\_tags projects 标签变更 标签使用计数

update\_projects\_updated\_at projects UPDATE 更新时间戳

## 4.4 RLS 要点

task\_reviews / completion\_reviews / project\_diary / project\_messages / project\_agreements / prize\_signatures :读写限定

## 项目成员。

evidence :本人可读写; approved 公开可见;admin 可读写。

reports / dispute\_marks :仅举报双方或 admin 可见。

project\_applications :本人可提交;负责人通过 accept\_application 处理。

# 5. 核心算法:四维声誉

存于 profiles 四列,由 recompute\_user\_reputation 计算。

## 5.1 E\*(评价信誉)

C\_p / W\_p / R\_p = \_rep\_trimmed\_avg(该维度分数, 5) -- 每项目内

v\_c / v\_w / v\_r = 跨项目平均(C\_p / W\_p / R\_p) E = 0.34·v\_c + 0.29·v\_w + 0.37·v\_r -- 1~5 E\* = (E − 1) / 4 × 100 -- 0~100 任一维度缺失 → E\* = NULL

## 5.2 B\*(行为信誉)

完成率 = count(status='completed') / count(status<>'cancelled') 迟交天数 = \_rep\_trimmed\_avg(迟到天数, 6) -- 迟交>5 才去极值 打卡 I = 最近连续 21 天有日记 ? 1 : 0 B\* = clamp(100·完成率 − 10·迟交天数 + 20·I, 0, 100)

## 5.3 S\*(稳定性)

W\_p 列表 = 每个项目的 W 均分(12 个月滚动窗口) 样本方差 = variance(W\_p) -- Postgres 样本方差 /(n−1)

S\* = 100·(1 − min(样本方差 / 4, 1)) 仅 1 个项目 → 方差 NULL → S\* = NULL

## 5.4 O(成果信誉)

O = count(evidence where user\_id = u AND status = 'approved')

## 评分来源:

### C/R(沟通/协作): task\_reviews (负责人 + 成员都评)。

W(工作): task\_reviews (仅负责人评)+ completion\_reviews (成员评负责人)。

# 6. 认证与授权

## 6.1 无密码登录(Magic Link)

### 创想社CIS技术说明档 3


<!-- Page 4 -->

注册/登录 → signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser } })

→ Supabase 发送魔法链接 → 用户点击 → 带 token 跳回 emailRedirectTo → 客户端 detectSessionInUrl 自动恢复会话 → onAuthStateChange('SIGNED\_IN')

登录: shouldCreateUser: false (仅已注册用户)。

注册: shouldCreateUser: true ;注册信息暂存 localStorage.cis.pendingRegister 。

SupabaseContext 的 SIGNED\_IN 回调中,若存在 pending 且邮箱匹配 → 自动 upsert 档案 → 清除 pending。

## 6.2 三级登录标识

层级 字段 用途

教育邮箱 auth.users.email / profiles.email 主登录

备用邮箱 profiles.edu\_email 双重验证/换绑

手机号 profiles.phone 注册必填

## 6.3 密码兜底

保留 signInWithPassword 入口(供 admin@cis.test 等后台账号)。

# 7. 前端技术要点

Supabase 单例: SupabaseContext 提供全局 supabase / authUser / authLoading , getSession 一次。

路由懒加载: React.lazy + Suspense ,按页面分包(如 react-markdown 只打进 OngoingProjects 包)。

容错封装: withTimeout (8s/30s 超时)+ withRetry (重试)包裹所有 SDK 调用。

### 路由守卫: RequireAuth 处理登录态未确定(加载)与未登录(跳转)。

数据实时: supabase.channel().on('postgres\_changes', ...) 订阅聊天/事件/任务。

四维可视化: ReputationPanel 雷达图(E/B/S/O)+ 紧凑卡片两种模式。

# 8. 数据流示例

\[任务提交\] → tasks 表 INSERT

→ 触发器 tasks\_recompute → recompute\_user\_reputation(assignee) ├─ E\*: 聚合 task\_reviews + completion\_reviews 的 C/W/R ├─ B\*: 统计 tasks(完成率/迟交)+ project\_diary(打卡) ├─ S\*: 跨项目 W 方差 └─ O : evidence approved 计数

→ 写回 profiles 四维 → 前端 ReputationPanel 读取渲染

\[举报\] → reports INSERT

→ 管理员 review\_report(通过) → 双方各插 dispute\_marks(active) → resolve\_report(撤销) → dispute\_marks 转 revoked + revoked\_at(审计留痕)

# 9. 构建与部署

### npm install

### npm run dev # http://localhost:3000

### npm run build # 输出 dist/

环境变量: .env.local 配 VITE\_SUPABASE\_URL / VITE\_SUPABASE\_ANON\_KEY (代码内有 fallback)。

### 魔法链接:需在 Supabase Dashboard → Auth → URL Configuration 将部署域名加入 Allow List。

创想社CIS技术说明档 4


<!-- Page 5 -->

迁移:SQL 文件在 supabase/migrations/ ,按日期顺序幂等应用。

创想社CIS技术说明档 5

