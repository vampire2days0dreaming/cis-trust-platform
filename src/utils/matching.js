// 匹配算法工具函数
export function scoreMatch(project, profile) {
  const reqTags = new Set((project.requiredTags || []).map(s => s.toLowerCase()));
  const reqMajors = new Set((project.majors || []).map(s => s.toLowerCase()));
  const userTags = new Set((profile.tags || []).map(s => s.toLowerCase()));
  const userMajors = new Set((profile.majors || []).map(s => s.toLowerCase()));

  let tagHits = 0;
  reqTags.forEach(t => { if (userTags.has(t)) tagHits++; });
  
  let majorHits = 0;
  reqMajors.forEach(m => { if (userMajors.has(m)) majorHits++; });

  const tagScore = reqTags.size ? tagHits / reqTags.size : 0.2;
  const majorScore = reqMajors.size ? majorHits / reqMajors.size : 0.2;
  
  const textScore = (() => {
    const text = `${project.title} ${(project.privateBrief || project.description || '')}`.toLowerCase();
    let points = 0;
    profile.tags.forEach(t => { if (text.includes(t.toLowerCase())) points += 0.02; });
    profile.majors.forEach(m => { if (text.includes(m.toLowerCase())) points += 0.03; });
    return Math.min(points, 0.3);
  })();

  const score = 0.55 * tagScore + 0.35 * majorScore + 0.10 * textScore;
  return Math.max(0, Math.min(1, score));
}

export function uniq(arr) {
  return Array.from(new Set(arr));
}


