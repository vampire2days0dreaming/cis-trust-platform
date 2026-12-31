from itertools import combinations_with_replacement
from pathlib import Path

import matplotlib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.patches import Patch

matplotlib.rcParams['font.sans-serif'] = ['SimHei', 'Microsoft YaHei', 'Arial Unicode MS']
matplotlib.rcParams['axes.unicode_minus'] = False

thresholds = [2.0, 3.0, 4.0, 5.0]
output_dir = Path(__file__).resolve().parent / "results"
output_dir.mkdir(parents=True, exist_ok=True)

# Each reference interval is taken from the qualitative ranges in the project notes.
reference_ranges = {
    (1, 1, 1, 1, 5): (0, 50),
    (1, 5, 5, 5, 1): (0, 50),
    (3, 3, 3, 3, 3): (100, 100),
    (1, 2, 3, 4, 5): (0, 50),
    (2, 3, 4, 2, 3): (60, 90),
    (5, 4, 3, 2, 1): (0, 50),
    (2, 2, 3, 2, 2): (60, 90),
    (2, 2, 3, 4, 2): (60, 80),
    (2, 2, 3, 3, 2): (75, 95),
    (2, 2, 3, 3, 3): (75, 95),
    (2, 2, 1, 1, 1): (75, 95),
}

# Order is ignored, so equivalent listed sequences share one reference row.
reference_ranges = {
    tuple(sorted(sequence)): score_range
    for sequence, score_range in reference_ranges.items()
}

# ========== 1. Exhaustively generate all 126 multisets ==========
combinations = list(combinations_with_replacement([1, 2, 3, 4, 5], 5))
if len(combinations) != 126:
    raise RuntimeError(f'Expected 126 combinations, got {len(combinations)}')

# ========== 2. Calculate sample variance and stability scores ==========
all_rows = []
for sequence in combinations:
    variance = np.var(sequence, ddof=1)
    row = {'测试数据': str(sequence), '样本方差': variance}
    for threshold in thresholds:
        score = 100 * (1 - min(variance / threshold, 1))
        row[f'阈值{threshold}'] = score
    all_rows.append(row)

df_all = pd.DataFrame(all_rows)
df_all = df_all.sort_values(
    ['阈值4.0', '测试数据'], ascending=[False, True]
).reset_index(drop=True)
df_all.insert(0, '序号', np.arange(1, len(df_all) + 1))
df_all.to_csv(
    output_dir / '稳定性分数_全部126种组合.csv',
    index=False,
    encoding='utf-8-sig',
    float_format='%.1f',
)

# ========== 3. Compare reference ranges with each threshold ==========
overlap_rows = []
for sequence, (lower, upper) in reference_ranges.items():
    variance = np.var(sequence, ddof=1)
    row = {
        '测试数据': str(sequence),
        '样本方差': variance,
        '预期下限': lower,
        '预期上限': upper,
    }
    for threshold in thresholds:
        score = 100 * (1 - min(variance / threshold, 1))
        row[f'阈值{threshold}得分'] = score
        row[f'阈值{threshold}落入范围'] = '是' if lower <= score <= upper else '否'
    overlap_rows.append(row)

df_overlap = pd.DataFrame(overlap_rows)
df_overlap.to_csv(
    output_dir / '典型样本_预期范围重合表.csv',
    index=False,
    encoding='utf-8-sig',
    float_format='%.1f',
)

summary_rows = []
for threshold in thresholds:
    matches = (df_overlap[f'阈值{threshold}落入范围'] == '是').sum()
    total = len(df_overlap)
    summary_rows.append({
        '阈值': threshold,
        '范围符合数': int(matches),
        '参照样本数': total,
        '范围符合率(%)': 100 * matches / total,
    })
df_summary = pd.DataFrame(summary_rows)

# ========== Figure 1: all combinations across four thresholds ==========
df_by_variance = df_all.sort_values('样本方差').reset_index(drop=True)
positions = np.arange(1, len(df_by_variance) + 1)
fig, ax = plt.subplots(figsize=(13, 6.5))
for threshold in thresholds:
    ax.plot(
        positions,
        df_by_variance[f'阈值{threshold}'],
        linewidth=1.8,
        label=f'阈值 {threshold:.1f}',
    )
ax.set_xlabel('组合序号（按样本方差从低到高排列）')
ax.set_ylabel('稳定性分数')
ax.set_title('126种评分组合在不同方差阈值下的稳定性分数')
ax.set_xlim(1, len(df_by_variance))
ax.set_ylim(-3, 103)
ax.set_xticks(np.arange(1, len(df_by_variance) + 1, 10))
ax.grid(axis='y', alpha=0.28)
ax.legend(ncol=4, frameon=False)
fig.tight_layout()
fig.savefig(output_dir / '全部126种组合_阈值折线图.png', dpi=200)
plt.close(fig)

# ========== Figure 2: typical examples with expected-range blocks ==========
fig, ax = plt.subplots(figsize=(15, 7))
reference_positions = np.arange(len(df_overlap))
for position, row in df_overlap.iterrows():
    ax.fill_between(
        [position - 0.38, position + 0.38],
        row['预期下限'],
        row['预期上限'],
        color='#7DB7A8',
        alpha=0.24,
        linewidth=0,
    )

for threshold in thresholds:
    ax.plot(
        reference_positions,
        df_overlap[f'阈值{threshold}得分'],
        marker='o',
        markersize=4.5,
        linewidth=1.8,
        label=f'阈值 {threshold:.1f}',
    )

ax.set_xticks(reference_positions)
ax.set_xticklabels(df_overlap['测试数据'], rotation=40, ha='right', fontsize=8)
ax.set_xlabel('典型评分组合（顺序不敏感，重复组合已合并）')
ax.set_ylabel('稳定性分数')
ax.set_title('典型样本：不同阈值得分与预期范围对照')
ax.set_ylim(-3, 103)
ax.grid(axis='y', alpha=0.28)
ax.legend(
    handles=[*ax.get_legend_handles_labels()[0], Patch(
        facecolor='#7DB7A8', alpha=0.35, label='预期分数范围'
    )],
    labels=[*ax.get_legend_handles_labels()[1], '预期分数范围'],
    ncol=5,
    frameon=False,
)
fig.tight_layout()
fig.savefig(output_dir / '典型样本_预期范围对照图.png', dpi=200)
plt.close(fig)

# ========== 4. Print result tables and validation summary ==========
pd.set_option('display.max_rows', None)
pd.set_option('display.width', 220)
pd.set_option('display.max_columns', None)

print(f'穷举组合数: {len(combinations)}')
print('\n全部组合表（按阈值4.0得分从高到低）')
print(df_all.round(1).to_string(index=False))
print('\n典型样本预期范围重合表')
print(df_overlap.round(1).to_string(index=False))
print('\n阈值范围符合率（仅表示与现有典型样本区间相符，不是实际分类准确率）')
print(df_summary.round(1).to_string(index=False))
print('\n输出文件:')
print(output_dir / '稳定性分数_全部126种组合.csv')
print(output_dir / '典型样本_预期范围重合表.csv')
print(output_dir / '全部126种组合_阈值折线图.png')
print(output_dir / '典型样本_预期范围对照图.png')