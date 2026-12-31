# React 项目结构说明

本项目已按照典型的 React 大型框架结构进行组织。

## 📁 目录结构

```
src/
├── app/                    # 应用核心
│   └── App.jsx            # 主应用组件（路由配置）
│
├── components/            # React 组件
│   ├── ui/               # 基础 UI 组件
│   │   ├── AuthDialog.jsx
│   │   └── TagInput.jsx
│   ├── layout/           # 布局组件
│   │   ├── ErrorBoundary.jsx
│   │   ├── Footer.jsx
│   │   └── Header.jsx
│   └── features/        # 功能组件
│       └── DataMigration.jsx
│
├── pages/                # 页面组件
│   ├── Admin.jsx
│   ├── Appeal.jsx
│   ├── Auth.jsx
│   ├── Chat.jsx
│   ├── Explore.jsx
│   ├── Home.jsx
│   ├── MyProfile.jsx
│   ├── NewProject.jsx
│   ├── Notifications.jsx
│   ├── Profiles.jsx
│   └── Projects.jsx
│
├── hooks/                # 自定义 Hooks
│   ├── useMyProfile.js
│   ├── useProfiles.js
│   ├── useProjects.js
│   ├── useStorage.js
│   └── useSupabase.js
│
├── services/             # API 服务层（待扩展）
│
├── lib/                  # 第三方库封装（待扩展）
│
├── utils/                # 工具函数
│   ├── matching.js
│   ├── migrateData.js
│   └── storage.js
│
├── config/               # 配置文件
│   └── supabase.js
│
├── constants/            # 常量定义
│   └── storage.js
│
├── styles/               # 样式文件
│   └── index.css
│
├── assets/               # 静态资源（图片、字体等）
│
└── main.jsx              # 应用入口文件
```

## 📝 目录说明

### `app/`
应用核心目录，包含主应用组件和路由配置。

### `components/`
所有 React 组件按功能分类：
- **`ui/`**: 可复用的基础 UI 组件（按钮、输入框、对话框等）
- **`layout/`**: 布局相关组件（页头、页脚、错误边界等）
- **`features/`**: 功能特定的组件（数据迁移、业务逻辑组件等）

### `pages/`
页面级组件，对应路由中的各个页面。

### `hooks/`
自定义 React Hooks，用于封装可复用的状态逻辑。

### `services/`
API 服务层，用于封装所有与后端 API 的交互（待扩展）。

### `lib/`
第三方库的封装和扩展（待扩展）。

### `utils/`
纯函数工具，不依赖 React。

### `config/`
应用配置文件。

### `constants/`
常量定义，避免魔法字符串和数字。

### `styles/`
全局样式文件。

### `assets/`
静态资源文件（图片、字体、图标等）。

## 🔄 导入路径示例

```javascript
// 导入组件
import Header from '../components/layout/Header';
import TagInput from '../components/ui/TagInput';
import DataMigration from '../components/features/DataMigration';

// 导入 Hooks
import { useSupabase } from '../hooks/useSupabase';

// 导入工具函数
import { scoreMatch } from '../utils/matching';

// 导入常量
import { STORAGE_KEYS } from '../constants/storage';

// 导入样式
import '../styles/index.css';
```

## ✅ 已完成的重构

- ✅ 创建了标准的目录结构
- ✅ 将组件按功能分类（ui/layout/features）
- ✅ 移动 App.jsx 到 app/ 目录
- ✅ 创建了 constants/ 目录存放常量
- ✅ 移动样式文件到 styles/ 目录
- ✅ 更新了所有导入路径
- ✅ 创建了 services/、lib/、assets/ 等预留目录

## 🚀 后续扩展建议

1. **services/**: 创建 API 服务文件，如 `api/projects.js`、`api/profiles.js`
2. **lib/**: 封装 Supabase 客户端初始化逻辑
3. **assets/**: 添加图片、图标等静态资源
4. **types/**: 如果迁移到 TypeScript，添加类型定义
