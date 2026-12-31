// 数据迁移工具：将 localStorage 数据同步到 Supabase 数据库

import { STORAGE_KEYS, readStore } from './storage';

/**
 * 迁移项目数据到 Supabase
 */
export async function migrateProjects(supabase, authUser) {
  if (!supabase || !authUser) {
    throw new Error('请先登录');
  }

  const localProjects = readStore(STORAGE_KEYS.projects, []);
  
  if (localProjects.length === 0) {
    console.log('没有需要迁移的项目数据');
    return { success: 0, failed: 0, skipped: 0 };
  }

  let success = 0;
  let failed = 0;
  let skipped = 0;

  for (const project of localProjects) {
    try {
      // 检查项目是否已存在
      const { data: existing } = await supabase
        .from('projects')
        .select('id')
        .eq('id', project.id)
        .single();

      if (existing) {
        skipped++;
        continue;
      }

      // 迁移项目
      const { error } = await supabase
        .from('projects')
        .insert({
          id: project.id,
          owner_id: project.ownerId || authUser.id,
          title: project.title,
          private_brief: project.privateBrief || null,
          majors: project.majors || [],
          required_tags: project.requiredTags || [],
          roles: project.roles || [],
          goal: project.goal || 'project',
          contact: project.contact || null,
          created_at: project.createdAt || new Date().toISOString()
        });

      if (error) throw error;
      success++;
    } catch (err) {
      console.error(`迁移项目失败 (${project.title}):`, err);
      failed++;
    }
  }

  return { success, failed, skipped };
}

/**
 * 迁移人才档案数据到 Supabase
 */
export async function migrateProfiles(supabase, authUser) {
  if (!supabase || !authUser) {
    throw new Error('请先登录');
  }

  const localProfiles = readStore(STORAGE_KEYS.profiles, []);
  const myProfile = readStore(STORAGE_KEYS.myProfile, null);

  // 合并所有档案
  const allProfiles = [...localProfiles];
  if (myProfile && !allProfiles.find(p => p.id === myProfile.id)) {
    allProfiles.push(myProfile);
  }

  if (allProfiles.length === 0) {
    console.log('没有需要迁移的档案数据');
    return { success: 0, failed: 0, skipped: 0 };
  }

  let success = 0;
  let failed = 0;
  let skipped = 0;

  for (const profile of allProfiles) {
    try {
      // 对于没有 user_id 的旧数据，需要关联到当前用户或创建映射
      // 这里简化处理：如果是当前用户的档案，使用当前用户ID
      let userId = profile.user_id || profile.userId;
      
      // 如果没有 user_id，尝试通过邮箱匹配
      if (!userId && profile.email) {
        const { data: user } = await supabase.auth.admin.getUserByEmail(profile.email);
        if (user) {
          userId = user.id;
        }
      }

      // 如果还是没有 user_id，且是"我的档案"，使用当前登录用户
      if (!userId && profile.id === myProfile?.id) {
        userId = authUser.id;
      }

      if (!userId) {
        skipped++;
        continue;
      }

      // 检查档案是否已存在
      const { data: existing } = await supabase
        .from('profiles')
        .select('user_id')
        .eq('user_id', userId)
        .single();

      if (existing) {
        // 更新现有档案
        const { error } = await supabase
          .from('profiles')
          .update({
            name: profile.name,
            email: profile.email || null,
            majors: profile.majors || [],
            tags: profile.tags || [],
            bio: profile.bio || null,
            contact: profile.contact || null,
            grade: profile.grade || null,
            achievements: profile.achievements || null,
            photo: profile.photo || null
          })
          .eq('user_id', userId);

        if (error) throw error;
        success++;
      } else {
        // 创建新档案
        const { error } = await supabase
          .from('profiles')
          .insert({
            user_id: userId,
            name: profile.name,
            email: profile.email || null,
            majors: profile.majors || [],
            tags: profile.tags || [],
            bio: profile.bio || null,
            contact: profile.contact || null,
            grade: profile.grade || null,
            achievements: profile.achievements || null,
            photo: profile.photo || null
          });

        if (error) throw error;
        success++;
      }
    } catch (err) {
      console.error(`迁移档案失败 (${profile.name}):`, err);
      failed++;
    }
  }

  return { success, failed, skipped };
}

/**
 * 执行完整的数据迁移
 */
export async function migrateAllData(supabase, authUser) {
  const results = {
    projects: { success: 0, failed: 0, skipped: 0 },
    profiles: { success: 0, failed: 0, skipped: 0 }
  };

  try {
    console.log('开始迁移项目数据...');
    results.projects = await migrateProjects(supabase, authUser);
    console.log('项目迁移完成:', results.projects);

    console.log('开始迁移档案数据...');
    results.profiles = await migrateProfiles(supabase, authUser);
    console.log('档案迁移完成:', results.profiles);

    return results;
  } catch (err) {
    console.error('数据迁移失败:', err);
    throw err;
  }
}


