import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { useSupabase } from '../hooks/useSupabase';
import { useMyProfile } from '../hooks/useMyProfile';
import { useProjects } from '../hooks/useProjects';
import { useTasks } from '../hooks/useTasks';
import { useProjectMembers } from '../hooks/useProjectMembers';
import AgreementSign from '../components/features/AgreementSign';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

function getMonthMatrix(year, month) {
  const first = new Date(year, month, 1);
  const startDay = first.getDay(); // 0 Sun .. 6 Sat
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const matrix = [];
  let week = new Array(7).fill(null);
  let day = 1;

  for (let i = 0; i < 7; i++) {
    if (i >= startDay) {
      week[i] = new Date(year, month, day++);
    }
  }
  matrix.push(week);

  while (day <= daysInMonth) {
    week = new Array(7).fill(null);
    for (let i = 0; i < 7 && day <= daysInMonth; i++) {
      week[i] = new Date(year, month, day++);
    }
    matrix.push(week);
  }

  return matrix;
}

function CalendarTab({ project, isOwner, events, setEvents, finalDeadline, setFinalDeadline, supabase, authUser }) {
  const [viewDate, setViewDate] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState(null);
  const [title, setTitle] = useState('');
  const [visibleToAll, setVisibleToAll] = useState(false);

  const visibleEvents = events.filter(ev => ev.visible_to_all || ev.created_by === authUser?.id || isOwner);

  useEffect(() => {
    setSelectedDate(null);
  }, [project?.id]);

  const addEventDB = async (dateStr) => {
    if (!title || !dateStr || !project) return;
    try {
      const v = isOwner ? !!visibleToAll : false;
      await withRetry(() => withTimeout(
        supabase.from('project_events').insert({ project_id: project.id, title, date: dateStr, created_by: authUser?.id, visible_to_all: v }).select(),
        30000,
        '添加事件'
      ));
      setTitle(''); setVisibleToAll(false);
    } catch (err) {
      console.error('添加事件失败:', err);
      alert('添加事件失败: ' + err.message);
    }
  };

  const updateEventDB = async (ev, updates) => {
    if (!ev || !project) return;
    if (ev.visible_to_all && !isOwner && ev.created_by !== authUser?.id) {
      alert('此事件为负责人设为全员可见，您不能修改');
      return;
    }
    if (updates.visible_to_all && !isOwner) {
      updates.visible_to_all = false;
    }

    try {
      await withRetry(() => withTimeout(
        supabase.from('project_events').update(updates).eq('id', ev.id).eq('project_id', project.id),
        30000,
        '更新事件'
      ));
    } catch (err) {
      console.error('更新事件失败:', err);
    }
  };

  const deleteEventDB = async (ev) => {
    if (!ev || !project) return;
    if (ev.visible_to_all && !isOwner && ev.created_by !== authUser?.id) {
      alert('此事件为负责人设为全员可见，您不能删除');
      return;
    }
    try {
      await withRetry(() => withTimeout(
        supabase.from('project_events').delete().eq('id', ev.id).eq('project_id', project.id),
        30000,
        '删除事件'
      ));
    } catch (err) {
      console.error('删除事件失败:', err);
    }
  };

  const matrix = getMonthMatrix(viewDate.year, viewDate.month);

  const eventsByDate = {};
  visibleEvents.forEach(ev => {
    if (!ev.date) return;
    const k = (new Date(ev.date)).toISOString().slice(0,10);
    eventsByDate[k] = eventsByDate[k] || [];
    eventsByDate[k].push(ev);
  });

  return (
    <div className="ongoing-tab">
      <h3>日历</h3>
      <div style={{ display: 'flex', gap: 16 }}>
        <div style={{ minWidth: 340 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button onClick={() => setViewDate(d => {
              const m = d.month - 1 < 0 ? 11 : d.month - 1;
              const y = d.month - 1 < 0 ? d.year -1 : d.year;
              return { year: y, month: m };
            })}>{'<'}</button>
            <div style={{ fontWeight: 600 }}>{viewDate.year}年{viewDate.month + 1}月</div>
            <button onClick={() => setViewDate(d => {
              const m = d.month + 1 > 11 ? 0 : d.month + 1;
              const y = d.month + 1 > 11 ? d.year + 1 : d.year;
              return { year: y, month: m };
            })}>{'>'}</button>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
            <thead>
              <tr>
                {['日','一','二','三','四','五','六'].map(d => <th key={d} style={{ padding: 8, textAlign: 'center', color: 'var(--muted)' }}>{d}</th>)}
              </tr>
            </thead>
            <tbody>
              {matrix.map((week, wi) => (
                <tr key={wi}>
                  {week.map((cell, ci) => {
                    const cls = { padding: 8, height: 80, verticalAlign: 'top', border: '1px solid rgba(255,255,255,0.04)' };
                    if (!cell) return <td key={ci} style={cls}></td>;
                    const k = cell.toISOString().slice(0,10);
                    const evs = eventsByDate[k] || [];
                    return (
                      <td key={ci} style={cls} onClick={() => setSelectedDate(k)}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>{cell.getDate()}</div>
                          <div style={{ display: 'flex', gap: 4 }}>
                            {evs.slice(0,3).map(e => <span key={e.id} style={{ width: 8, height: 8, borderRadius: 4, background: e.visible_to_all ? '#0b84ff' : '#999' }} title={e.title}></span>)}
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ flex: 1 }}>
          <div style={{ marginBottom: 12 }}>
            <strong>项目最终截止时间：</strong>
            {finalDeadline ? <span style={{ marginLeft: 8 }}>{finalDeadline}</span> : <span style={{ marginLeft: 8, color: 'var(--muted)' }}>未设置</span>}
            {isOwner && (
              <button style={{ marginLeft: 12 }} onClick={() => {
                const v = prompt('设置项目最终截止时间（YYYY-MM-DD）', finalDeadline || '');
                if (v) setFinalDeadline(v);
              }}>编辑</button>
            )}
          </div>

          <div>
            <div style={{ marginBottom: 8 }}><strong>日期：</strong> {selectedDate || '未选择'}</div>

            {selectedDate && (
              <div>
                <h4>该日事件</h4>
                <ul>
                  {(eventsByDate[selectedDate] || []).map(ev => (
                    <li key={ev.id} style={{ marginBottom: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <div>
                          <strong>{ev.title}</strong>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ev.visible_to_all ? '全员可见' : (ev.created_by === authUser?.id ? '仅自己可见' : '仅负责人或本人可见')}</div>
                        </div>
                        <div>
                          {(ev.created_by === authUser?.id || isOwner) && (
                            <button onClick={() => {
                              const t = prompt('编辑事件标题', ev.title);
                              if (t !== null) updateEventDB(ev, { title: t });
                            }}>编辑</button>
                          )}
                          {(ev.created_by === authUser?.id || isOwner) && (
                            <button style={{ marginLeft: 8 }} onClick={() => deleteEventDB(ev)}>删除</button>
                          )}
                          {isOwner && (
                            <label style={{ marginLeft: 8 }}>
                              <input type="checkbox" checked={!!ev.visible_to_all} onChange={e => updateEventDB(ev, { visible_to_all: e.target.checked })} /> 全员可见
                            </label>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <div style={{ marginTop: 12 }}>
                  <h4>添加事件</h4>
                  <input placeholder="事件标题" value={title} onChange={e => setTitle(e.target.value)} />
                  {isOwner ? (
                    <label style={{ marginLeft: 8 }}>
                      <input type="checkbox" checked={visibleToAll} onChange={e => setVisibleToAll(e.target.checked)} /> 全员可见
                    </label>
                  ) : (
                    <span style={{ marginLeft: 8, color: 'var(--muted)' }}>非负责人添加的事件仅自己可见</span>
                  )}
                  <div style={{ marginTop: 8 }}>
                    <button onClick={() => addEventDB(selectedDate)}>添加</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function TasksTab({ project, isOwner, supabase, authUser }) {
  const { tasks, loading, createTask, updateTask, deleteTask } = useTasks(project?.id);
  const { members } = useProjectMembers(project?.id);
  const myId = authUser?.id;
  const [title, setTitle] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [due, setDue] = useState('');
  const [reviewTask, setReviewTask] = useState(null);
  const [review, setReview] = useState({ c: 5, w: 5, d: 5 });

  const memberName = (id) => members.find((m) => m.user_id === id)?.userName || '未分配';

  const addTask = async () => {
    if (!title || !project) return;
    try {
      await createTask({ title, assigneeId: assigneeId || null, dueDate: due || null });
      setTitle(''); setAssigneeId(''); setDue('');
    } catch (err) {
      console.error('添加任务失败:', err);
      alert('添加任务失败: ' + err.message);
    }
  };

  const toggleComplete = async (t) => {
    try {
      await updateTask(t.id, { status: t.status === 'completed' ? 'todo' : 'completed' });
    } catch (err) {
      console.error('更新完成状态失败:', err);
    }
  };

  const submitReview = async () => {
    if (!reviewTask || !reviewTask.assignee_id) return;
    try {
      const { error } = await withRetry(() => withTimeout(
        supabase.from('task_reviews').upsert({
          task_id: reviewTask.id,
          reviewer_id: authUser?.id,
          reviewee_id: reviewTask.assignee_id,
          c_score: review.c,
          w_score: isOwner ? review.w : null,
          d_score: review.d
        }, { onConflict: 'task_id,reviewer_id' }),
        30000,
        '提交互评'
      ));
      if (error) throw error;
      setReviewTask(null);
      alert('互评已提交');
    } catch (err) {
      console.error('提交互评失败:', err);
      alert('提交互评失败: ' + err.message);
    }
  };

  const stars = (val, onChange) => (
    <span style={{ display: 'inline-flex', gap: '2px' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, padding: 0, color: n <= val ? '#ffb400' : 'var(--border)' }}
        >
          ★
        </button>
      ))}
    </span>
  );

  return (
    <div className="ongoing-tab">
      <h3>任务分配</h3>
      {isOwner ? (
        <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="任务标题" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">分配到成员</option>
            {members.map((m) => (
              <option key={m.id} value={m.user_id}>{m.userName}</option>
            ))}
          </select>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <button onClick={addTask}>添加任务</button>
        </div>
      ) : (
        <div style={{ marginBottom: 12, color: 'var(--muted)' }}>只有负责人可以添加任务；成员可标注完成并对已完成任务互评</div>
      )}

      {loading ? (
        <div className="empty">加载中...</div>
      ) : (
        <ul>
          {tasks.map((t) => {
            const assignedToMe = t.assignee_id === myId;
            const canToggle = assignedToMe || isOwner || !t.assignee_id;
            const statusLabel = t.status === 'completed' ? '已完成' : t.status === 'in_progress' ? '进行中' : t.status === 'review' ? '待验收' : '待办';
            return (
              <li key={t.id} style={{ marginBottom: 8 }}>
                <div>
                  <strong>{t.title}</strong>
                  {t.due_date ? <span style={{ marginLeft: 6, fontSize: 12 }}>（截止：{String(t.due_date).slice(0, 10)}）</span> : null}
                  <span style={{ marginLeft: 8, fontSize: 12, color: t.status === 'completed' ? 'green' : 'var(--muted)' }}>{statusLabel}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>分配：{memberName(t.assignee_id)}</div>
                <div style={{ marginTop: 6 }}>
                  {canToggle && <button onClick={() => toggleComplete(t)}>{t.status === 'completed' ? '取消完成' : '标为完成'}</button>}
                  {t.status === 'completed' && t.assignee_id && t.assignee_id !== myId && (
                    <button style={{ marginLeft: 8 }} onClick={() => { setReviewTask(t); setReview({ c: 5, w: 5, d: 5 }); }}>互评</button>
                  )}
                  {isOwner && <button style={{ marginLeft: 8 }} onClick={() => { if (window.confirm('删除该任务？')) deleteTask(t.id); }}>删除</button>}
                </div>
              </li>
            );
          })}
          {tasks.length === 0 && <li style={{ color: 'var(--muted)' }}>暂无任务</li>}
        </ul>
      )}

      {reviewTask && (
        <div className="card" style={{ marginTop: 12, padding: 12 }}>
          <h4 style={{ marginTop: 0 }}>互评：{reviewTask.title}</h4>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 0 }}>
            {isOwner ? '你是负责人：评价沟通(C)、工作(W)、协作(R) 三维' : '你是项目成员：评价沟通(C)、协作(R) 两维（工作 W 仅负责人可评）'}
          </p>
          <div style={{ marginBottom: 4 }}>沟通(C)：{stars(review.c, (v) => setReview({ ...review, c: v }))}</div>
          {isOwner && <div style={{ marginBottom: 4 }}>工作(W)：{stars(review.w, (v) => setReview({ ...review, w: v }))}</div>}
          <div style={{ marginBottom: 8 }}>协作(R)：{stars(review.d, (v) => setReview({ ...review, d: v }))}</div>
          <div>
            <button className="primary" onClick={submitReview}>提交互评</button>
            <button className="ghost" style={{ marginLeft: 8 }} onClick={() => setReviewTask(null)}>取消</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ChatTab({ project, members, myProfile, supabase, authUser }) {
  const [messagesLocal, setMessagesLocal] = useState([]);
  const [text, setText] = useState('');

  const loadMessages = async () => {
    if (!project || !authUser?.id) return setMessagesLocal([]);
    try {
      const { data, error } = await withRetry(() => withTimeout(
        supabase.from('project_messages').select('*').eq('project_id', project.id).is('to_user', null).order('created_at', { ascending: true }),
        30000,
        '加载消息'
      ));
      if (error) throw error;
      setMessagesLocal(data || []);
    } catch (err) {
      console.error('加载消息失败:', err);
      setMessagesLocal([]);
    }
  };

  useEffect(() => { loadMessages(); }, [project?.id, authUser?.id]);

  const sendDB = async () => {
    if (!text || !project) return;
    try {
      await withRetry(() => withTimeout(
        supabase.from('project_messages').insert({ project_id: project.id, from_user: authUser?.id, from_name: myProfile?.nickname || myProfile?.name || myProfile?.email, text }).select(),
        30000,
        '发送消息'
      ));
      setText('');
    } catch (err) {
      console.error('发送消息失败:', err);
    }
  };

  return (
    <div className="ongoing-tab">
      <h3>聊天（群聊）</h3>

      <div style={{ border: '1px solid var(--muted)', padding: 8, height: 240, overflow: 'auto', background: 'var(--panel)' }}>
        {messagesLocal.map(m => (
          <div key={m.id} style={{ marginBottom: 8 }}>
            <strong>{m.from_name || m.from_user}</strong> <div>{m.text}</div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 8 }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="发送群聊消息" style={{ width: '70%' }} />
        <button onClick={sendDB} style={{ marginLeft: 8 }}>发送</button>
      </div>
    </div>
  );
}

function DiaryTab({ project, isOwner, supabase, authUser, myProfile }) {
  const [diaries, setDiaries] = useState([]);
  const [content, setContent] = useState('');
  const [diaryDate, setDiaryDate] = useState(new Date().toISOString().slice(0, 10));
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editDate, setEditDate] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [editPreviewMode, setEditPreviewMode] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);

  const DRAFT_KEY = `diary_draft_${project?.id}`;

  // 加载草稿
  useEffect(() => {
    if (!project) return;
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft) {
      try {
        const { content: draftContent, diaryDate: draftDate } = JSON.parse(draft);
        setContent(draftContent);
        setDiaryDate(draftDate);
        setHasDraft(true);
      } catch (e) {
        console.error('加载草稿失败:', e);
      }
    }
  }, [project?.id]);

  const loadDiaries = async () => {
    if (!project || !authUser?.id) return setDiaries([]);
    try {
      const { data, error } = await withRetry(() => withTimeout(
        supabase.from('project_diary').select('*').eq('project_id', project.id).order('created_at', { ascending: false }),
        30000,
        '加载日记'
      ));
      if (error) throw error;
      setDiaries(data || []);
    } catch (err) {
      console.error('加载日记失败:', err);
      setDiaries([]);
    }
  };

  useEffect(() => { loadDiaries(); }, [project?.id, authUser?.id]);

  const saveDraft = () => {
    if (!project) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ content, diaryDate }));
    setHasDraft(true);
    alert('✅ 日记已保存为草稿');
  };

  const clearDraft = () => {
    if (!project) return;
    localStorage.removeItem(DRAFT_KEY);
    setContent('');
    setDiaryDate(new Date().toISOString().slice(0, 10));
    setHasDraft(false);
    alert('✅ 草稿已清除');
  };

  const addDiaryDB = async () => {
    if (!content || !project) return;
    try {
      const { error: insertError } = await withRetry(() => withTimeout(
        supabase.from('project_diary').insert({
          project_id: project.id,
          title: content.trim().split('\n')[0].slice(0, 60) || '未命名日记',
          content,
          diary_date: diaryDate,
          created_by: authUser?.id,
          author_name: myProfile?.nickname || myProfile?.name || myProfile?.email || '未知用户'
        }).select(),
        30000,
        '发布日记'
      ));
      if (insertError) throw insertError;
      setContent('');
      setDiaryDate(new Date().toISOString().slice(0, 10));
      setPreviewMode(false);
      // 发布成功后静默清掉本地草稿，不再弹「草稿已清除」的误导提示
      localStorage.removeItem(DRAFT_KEY);
      setHasDraft(false);
      loadDiaries();
    } catch (err) {
      console.error('添加日记失败:', err);
      alert('添加日记失败: ' + err.message);
    }
  };

  const deleteDiaryDB = async (diaryId, createdBy) => {
    if (createdBy !== authUser?.id && !isOwner) {
      alert('只能删除自己的日记或由负责人删除');
      return;
    }
    try {
      await withRetry(() => withTimeout(
        supabase.from('project_diary').delete().eq('id', diaryId).eq('project_id', project.id),
        30000,
        '删除日记'
      ));
      loadDiaries();
    } catch (err) {
      console.error('删除日记失败:', err);
    }
  };

  const updateDiaryDB = async (diaryId, createdBy) => {
    if (createdBy !== authUser?.id && !isOwner) {
      alert('只能编辑自己的日记或由负责人编辑');
      return;
    }
    if (!editContent) {
      alert('内容不能为空');
      return;
    }
    try {
      await withRetry(() => withTimeout(
        supabase.from('project_diary').update({
          content: editContent,
          diary_date: editDate,
          updated_at: new Date().toISOString()
        }).eq('id', diaryId).eq('project_id', project.id),
        30000,
        '更新日记'
      ));
      setEditingId(null);
      setEditContent('');
      setEditDate('');
      setEditPreviewMode(false);
      loadDiaries();
    } catch (err) {
      console.error('更新日记失败:', err);
    }
  };

  const markdownComponents = {
    h1: ({node, ...props}) => <h1 style={{ marginTop: 16, marginBottom: 8, fontSize: '1.8em' }} {...props} />,
    h2: ({node, ...props}) => <h2 style={{ marginTop: 12, marginBottom: 6, fontSize: '1.5em' }} {...props} />,
    h3: ({node, ...props}) => <h3 style={{ marginTop: 10, marginBottom: 4, fontSize: '1.2em' }} {...props} />,
    p: ({node, ...props}) => <p style={{ marginBottom: 8, lineHeight: 1.6 }} {...props} />,
    ul: ({node, ...props}) => <ul style={{ marginLeft: 20, marginBottom: 8 }} {...props} />,
    ol: ({node, ...props}) => <ol style={{ marginLeft: 20, marginBottom: 8 }} {...props} />,
    li: ({node, ...props}) => <li style={{ marginBottom: 4, lineHeight: 1.6 }} {...props} />,
    code: ({node, inline, ...props}) => inline ? 
      <code style={{ background: 'rgba(0,0,0,0.1)', padding: '2px 6px', borderRadius: 3, fontFamily: 'monospace' }} {...props} /> :
      <pre style={{ background: 'rgba(0,0,0,0.15)', padding: 12, borderRadius: 4, overflow: 'auto', marginBottom: 8, fontFamily: 'monospace' }}>
        <code {...props} />
      </pre>,
    blockquote: ({node, ...props}) => <blockquote style={{ borderLeft: '4px solid #0b84ff', paddingLeft: 12, marginLeft: 0, marginBottom: 8, color: 'var(--muted)' }} {...props} />,
    a: ({node, ...props}) => <a style={{ color: '#0b84ff', textDecoration: 'underline' }} {...props} />,
    table: ({node, ...props}) => <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 8 }} {...props} />,
    thead: ({node, ...props}) => <thead style={{ background: 'rgba(0,0,0,0.05)' }} {...props} />,
    tr: ({node, ...props}) => <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }} {...props} />,
    th: ({node, ...props}) => <th style={{ padding: 8, textAlign: 'left' }} {...props} />,
    td: ({node, ...props}) => <td style={{ padding: 8 }} {...props} />,
  };

  return (
    <div className="ongoing-tab">
      <h3>📔 项目日记</h3>

      <div style={{ display: 'flex', gap: 16 }}>
        {/* 左边：编辑区域 */}
        <div style={{ flex: 1 }}>
          <div style={{ marginBottom: 16, padding: 12, background: 'var(--panel)', borderRadius: 4 }}>
            <h4>添加新日记 <span style={{ fontSize: 12, color: 'var(--muted)' }}>（支持 Markdown 格式）</span></h4>
            
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <button 
                onClick={() => setPreviewMode(false)} 
                className={!previewMode ? 'active' : ''}
                style={{ padding: '4px 12px', fontSize: 12 }}
              >
                ✏️ 编辑
              </button>
              <button 
                onClick={() => setPreviewMode(true)} 
                className={previewMode ? 'active' : ''}
                style={{ padding: '4px 12px', fontSize: 12 }}
              >
                👁️ 预览
              </button>
              <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 8 }}>
                💡 支持 # 标题、- 列表、**加粗**、`代码` 等 Markdown 语法
              </span>
            </div>

            {previewMode ? (
              <div style={{ 
                minHeight: 120, 
                padding: 8, 
                background: 'rgba(0,0,0,0.1)', 
                borderRadius: 4, 
                marginBottom: 8,
                fontSize: 14
              }}>
                <ReactMarkdown components={markdownComponents}>
                  {content || '（内容预览）'}
                </ReactMarkdown>
              </div>
            ) : (
              <textarea
                placeholder="日记内容（支持 Markdown 格式）"
                value={content}
                onChange={e => setContent(e.target.value)}
                style={{ width: '100%', height: 120, padding: 8, boxSizing: 'border-box', marginBottom: 8, fontFamily: 'monospace', fontSize: 13 }}
              />
            )}
            
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={addDiaryDB} style={{ flex: 1 }}>发布日记</button>
              <button onClick={saveDraft} style={{ flex: 1, background: 'rgba(11, 132, 255, 0.3)' }} title="保存到浏览器本地存储">💾 本地保存</button>
              {hasDraft && <button onClick={clearDraft} style={{ flex: 1, background: 'rgba(255, 107, 107, 0.3)' }} title="清除保存的草稿">🗑️ 清除草稿</button>}
            </div>
          </div>
        </div>

        {/* 右边：日期显示和最近日记 */}
        <div style={{ width: 250, minHeight: 400 }}>
          <div style={{ background: 'var(--panel)', borderRadius: 4, padding: 12, marginBottom: 16 }}>
            <h4 style={{ margin: '0 0 12px 0' }}>📅 日期设置</h4>
            
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: 'var(--muted)' }}>当前日记日期</label>
              <input 
                type="date" 
                value={diaryDate} 
                onChange={e => setDiaryDate(e.target.value)}
                style={{ width: '100%', padding: 6, boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ 
              background: 'rgba(11, 132, 255, 0.1)', 
              padding: 8, 
              borderRadius: 4, 
              textAlign: 'center',
              fontSize: 13,
              color: '#0b84ff'
            }}>
              📍 {new Date(diaryDate + 'T00:00:00').toLocaleDateString('zh-CN', { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric',
                weekday: 'long'
              })}
            </div>

            {hasDraft && (
              <div style={{ 
                marginTop: 12, 
                padding: 8, 
                background: 'rgba(255, 193, 7, 0.1)', 
                borderRadius: 4, 
                fontSize: 12,
                color: 'var(--muted)'
              }}>
                💾 <strong>有保存的草稿</strong><br/>
                内容：{content ? content.slice(0, 20) + (content.length > 20 ? '...' : '') : '（未输入）'}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--panel)', borderRadius: 4, padding: 12 }}>
            <h4 style={{ margin: '0 0 12px 0' }}>📝 最近日记</h4>
            <div style={{ maxHeight: 300, overflow: 'auto' }}>
              {diaries.slice(0, 5).map(diary => (
                <div key={diary.id} style={{ 
                  marginBottom: 8, 
                  paddingBottom: 8, 
                  borderBottom: '1px solid rgba(255,255,255,0.05)',
                  fontSize: 12
                }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>{(diary.title || diary.content || '').slice(0, 18)}</div>
                  <div style={{ color: 'var(--muted)', fontSize: 11 }}>
                    📅 {diary.diary_date ? new Date(diary.diary_date + 'T00:00:00').toLocaleDateString('zh-CN') : new Date(diary.created_at).toLocaleDateString('zh-CN')}
                  </div>
                </div>
              ))}
              {diaries.length === 0 && (
                <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 16 }}>暂无日记</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 日记列表 */}

      <div>
        {diaries.length === 0 ? (
          <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 20 }}>暂无日记记录</div>
        ) : (
          diaries.map(diary => (
            <div key={diary.id} style={{ marginBottom: 12, padding: 12, background: 'var(--panel)', borderRadius: 4, borderLeft: '4px solid #0b84ff' }}>
              {editingId === diary.id ? (
                <div>
                  
                  <div style={{ marginBottom: 8 }}>
                    <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: 'var(--muted)' }}>日期</label>
                    <input 
                      type="date" 
                      value={editDate} 
                      onChange={e => setEditDate(e.target.value)}
                      style={{ width: '100%', padding: 6, boxSizing: 'border-box' }}
                    />
                  </div>
                  
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <button 
                      onClick={() => setEditPreviewMode(false)} 
                      className={!editPreviewMode ? 'active' : ''}
                      style={{ padding: '4px 12px', fontSize: 12 }}
                    >
                      ✏️ 编辑
                    </button>
                    <button 
                      onClick={() => setEditPreviewMode(true)} 
                      className={editPreviewMode ? 'active' : ''}
                      style={{ padding: '4px 12px', fontSize: 12 }}
                    >
                      👁️ 预览
                    </button>
                  </div>

                  {editPreviewMode ? (
                    <div style={{ 
                      minHeight: 100, 
                      padding: 8, 
                      background: 'rgba(0,0,0,0.1)', 
                      borderRadius: 4, 
                      marginBottom: 8,
                      fontSize: 14
                    }}>
                      <ReactMarkdown components={markdownComponents}>
                        {editContent || '（内容预览）'}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <textarea
                      value={editContent}
                      onChange={e => setEditContent(e.target.value)}
                      style={{ width: '100%', height: 100, padding: 8, boxSizing: 'border-box', marginBottom: 8, fontFamily: 'monospace', fontSize: 13 }}
                      placeholder="编辑内容"
                    />
                  )}
                  
                  <button onClick={() => updateDiaryDB(diary.id, diary.created_by)}>保存</button>
                  <button onClick={() => setEditingId(null)} style={{ marginLeft: 8 }}>取消</button>
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {diary.author_name} • 📅 {diary.diary_date ? new Date(diary.diary_date + 'T00:00:00').toLocaleDateString('zh-CN') : new Date(diary.created_at).toLocaleDateString('zh-CN')}
                        <br/>
                        <span style={{ fontSize: 11 }}>
                          创建：{new Date(diary.created_at).toLocaleString('zh-CN')}
                          {diary.updated_at && diary.updated_at !== diary.created_at && (
                            <span> | 编辑：{new Date(diary.updated_at).toLocaleString('zh-CN')}</span>
                          )}
                        </span>
                      </div>
                    </div>
                    {(diary.created_by === authUser?.id || isOwner) && (
                      <div>
                        <button
                          onClick={() => {
                            setEditingId(diary.id);
                            setEditContent(diary.content);
                            setEditDate(diary.diary_date || new Date(diary.created_at).toISOString().slice(0, 10));
                            setEditPreviewMode(false);
                          }}
                          style={{ fontSize: 12, padding: '4px 8px' }}
                        >
                          编辑
                        </button>
                        <button
                          onClick={() => deleteDiaryDB(diary.id, diary.created_by)}
                          style={{ fontSize: 12, padding: '4px 8px', marginLeft: 4 }}
                        >
                          删除
                        </button>
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.8 }}>
                    <ReactMarkdown components={markdownComponents}>
                      {diary.content}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function CompletionTab({ project, isOwner, supabase, authUser }) {
  const [completed, setCompleted] = useState(project?.status === 'completed');
  const [rating, setRating] = useState(5);
  const [myReview, setMyReview] = useState(null);

  useEffect(() => {
    if (!project || !authUser) return;
    setCompleted(project.status === 'completed');
    withRetry(() => withTimeout(
      supabase.from('completion_reviews')
        .select('*')
        .eq('project_id', project.id)
        .eq('reviewer_id', authUser.id)
        .maybeSingle(),
      30000,
      '加载结项评价'
    )).then(({ data }) => {
        if (data) {
          setMyReview(data);
          setRating(data.w_score);
        }
      });
  }, [project?.id, authUser?.id]);

  const markCompleted = async () => {
    const { error } = await withRetry(() => withTimeout(
      supabase.from('projects').update({ status: 'completed' }).eq('id', project.id),
      30000,
      '标记结项'
    ));
    if (error) { alert('结项失败: ' + error.message); return; }
    setCompleted(true);
    alert('项目已结项 ✅');
  };

  const submitReview = async () => {
    const { error } = await withRetry(() => withTimeout(
      supabase.from('completion_reviews').upsert({
        project_id: project.id,
        reviewer_id: authUser.id,
        reviewee_id: project.owner_id,
        w_score: rating
      }, { onConflict: 'project_id,reviewer_id' }),
      30000,
      '提交结项评价'
    ));
    if (error) { alert('提交失败: ' + error.message); return; }
    setMyReview({ w_score: rating });
    alert('结项评价已提交');
  };

  const stars = (val, onChange) => (
    <span style={{ display: 'inline-flex', gap: '2px' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 22, padding: 0, color: n <= val ? '#ffb400' : 'var(--border)' }}>★</button>
      ))}
    </span>
  );

  return (
    <div className="ongoing-tab">
      <h3>结项</h3>
      {!completed ? (
        <div>
          <p>项目状态：<strong>进行中</strong></p>
          {isOwner ? (
            <button className="primary" onClick={markCompleted}>标记结项</button>
          ) : (
            <p style={{ color: 'var(--muted)' }}>等待负责人标记结项</p>
          )}
        </div>
      ) : (
        <div>
          <p>项目已结项 ✅</p>
          {!isOwner ? (
            <div className="card" style={{ padding: 12, marginTop: 12 }}>
              <h4 style={{ marginTop: 0 }}>给负责人打 W（工作能力，1-5星）</h4>
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>评判项目是否达到预期目标</p>
              <div style={{ margin: '8px 0' }}>{stars(rating, setRating)}</div>
              <button className="primary" onClick={submitReview}>{myReview ? '更新评价' : '提交评价'}</button>
              {myReview && <span style={{ marginLeft: 8, color: 'green' }}>已评 {myReview.w_score} 星</span>}
            </div>
          ) : (
            <p style={{ color: 'var(--muted)' }}>你是负责人，等待成员对你的工作能力(W)评价</p>
          )}
        </div>
      )}
    </div>
  );
}

function ApplicationsTab({ project, isOwner, supabase }) {
  const [applications, setApplications] = useState([]);
  const [profiles, setProfiles] = useState({});

  const loadApplications = async () => {
    if (!project) return;
    const { data, error } = await withRetry(() => withTimeout(
      supabase
        .from('project_applications')
        .select('*')
        .eq('project_id', project.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      30000,
      '加载申请'
    ));
    if (error) { console.error('加载申请失败:', error); return; }
    const apps = data || [];
    setApplications(apps);

    const ids = apps.map((a) => a.user_id).filter(Boolean);
    if (ids.length > 0) {
      const { data: profs } = await withRetry(() => withTimeout(
        supabase.from('profiles').select('user_id, nickname, email').in('user_id', ids),
        30000,
        '加载申请人档案'
      ));
      const map = {};
      (profs || []).forEach((p) => { map[p.user_id] = p; });
      setProfiles(map);
    }
  };

  useEffect(() => { loadApplications(); }, [project?.id]);

  const handleAccept = async (appId) => {
    const { error } = await supabase.rpc('accept_application', { _application_id: appId });
    if (error) { alert('通过失败: ' + error.message); return; }
    alert('已通过，该成员已加入项目');
    loadApplications();
  };

  const handleReject = async (appId) => {
    const { error } = await supabase.rpc('reject_application', { _application_id: appId });
    if (error) { alert('拒绝失败: ' + error.message); return; }
    alert('已拒绝');
    loadApplications();
  };

  return (
    <div className="ongoing-tab">
      <h3>申请</h3>
      {!isOwner ? (
        <p style={{ color: 'var(--muted)' }}>仅负责人可见申请列表</p>
      ) : applications.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>暂无待处理的申请</p>
      ) : (
        <ul>
          {applications.map((a) => (
            <li key={a.id} style={{ marginBottom: 8, padding: 12, background: 'var(--bg-secondary)', borderRadius: 6, listStyle: 'none' }}>
              <div><strong>{profiles[a.user_id]?.nickname || '未知用户'}</strong> <span style={{ fontSize: 12, color: 'var(--muted)' }}>{profiles[a.user_id]?.email || ''}</span></div>
              {a.message && <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>留言：{a.message}</div>}
              <div style={{ marginTop: 6 }}>
                <button className="primary small" onClick={() => handleAccept(a.id)}>通过</button>
                <button className="ghost small" style={{ marginLeft: 8, color: 'var(--bad)' }} onClick={() => handleReject(a.id)}>拒绝</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const REPORT_TYPES = {
  plagiarism: '抄袭侵权',
  fraud: '成果造假',
  prize: '奖金分配纠纷',
  misconduct: '恶意行为',
  illegal: '违法违规内容',
  other: '其它'
};
const REPORT_STATUS = { pending: '待审查', marked: '已标记', rejected: '已驳回', resolved: '已撤销' };

function ReportTab({ project, supabase, authUser }) {
  const { members } = useProjectMembers(project?.id);
  const [reportedId, setReportedId] = useState('');
  const [type, setType] = useState('plagiarism');
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myReports, setMyReports] = useState([]);

  const loadMyReports = async () => {
    if (!project || !authUser) return;
    const { data } = await withRetry(() => withTimeout(
      supabase.from('reports').select('*').eq('reporter_id', authUser.id).eq('project_id', project.id).order('created_at', { ascending: false }),
      30000,
      '加载我的举报'
    ));
    setMyReports(data || []);
  };

  useEffect(() => { loadMyReports(); }, [project?.id, authUser?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reportedId || !description.trim()) { alert('请选择被举报人并填写举报内容'); return; }
    setSubmitting(true);
    try {
      const { error } = await withRetry(() => withTimeout(
        supabase.from('reports').insert({
          reporter_id: authUser.id,
          reported_id: reportedId,
          project_id: project.id,
          type,
          description: description.trim(),
          evidence: evidence.trim() || null
        }),
        30000,
        '提交举报'
      ));
      if (error) throw error;
      setDescription(''); setEvidence(''); setReportedId('');
      await loadMyReports();
      alert('举报已提交（须附证据），等待平台形式审查');
    } catch (err) {
      alert('举报失败: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ongoing-tab">
      <h3>举报</h3>
      <form onSubmit={handleSubmit} className="card" style={{ padding: 12, marginBottom: 12 }}>
        <label>被举报人
          <select value={reportedId} onChange={(e) => setReportedId(e.target.value)} required>
            <option value="">选择项目成员</option>
            {members.filter((m) => m.user_id !== authUser?.id).map((m) => <option key={m.id} value={m.user_id}>{m.userName}</option>)}
          </select>
        </label>
        <label>举报类型
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(REPORT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>举报内容
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} required placeholder="详细描述争议情况" />
        </label>
        <label>证据材料（截图链接 / 存证哈希）
          <input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="https://... 或 SHA-256 哈希" />
        </label>
        <button className="primary" type="submit" disabled={submitting}>{submitting ? '提交中...' : '提交举报'}</button>
      </form>

      <h4>我的举报</h4>
      {myReports.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>暂无举报记录</p>
      ) : (
        <ul>
          {myReports.map((r) => (
            <li key={r.id} style={{ marginBottom: 8, padding: 12, background: 'var(--bg-secondary)', borderRadius: 6, listStyle: 'none' }}>
              <div><strong>{REPORT_TYPES[r.type]}</strong> <span style={{ fontSize: 12, color: 'var(--muted)' }}>{REPORT_STATUS[r.status]}</span></div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{r.description}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function OngoingProjects() {
  const { projects, loading, refresh } = useProjects();
  const { profile, loading: profileLoading } = useMyProfile();
  const { authUser, supabase } = useSupabase();
  const [selectedId, setSelectedId] = useState(null);
  const [myProjectIds, setMyProjectIds] = useState(null); // null = 加载中

  // 只加载「我的项目」：我是负责人或成员（负责人由 on_project_created_add_owner 触发器自动进成员表）
  useEffect(() => {
    if (!supabase || !authUser) { setMyProjectIds(new Set()); return; }
    withRetry(() => withTimeout(
      supabase.from('project_members').select('project_id').eq('user_id', authUser.id),
      30000,
      '加载我的项目'
    )).then(({ data, error }) => {
      if (error) { console.error('加载我的项目失败:', error); setMyProjectIds(new Set()); return; }
      setMyProjectIds(new Set((data || []).map((m) => m.project_id)));
    });
  }, [supabase, authUser?.id]);

  const myProjects = myProjectIds ? projects.filter((p) => myProjectIds.has(p.id)) : [];
  const project = myProjects.find((p) => p.id === selectedId) || myProjects[0] || null;

  const [tab, setTab] = useState('calendar');
  const [events, setEvents] = useState([]);
  const [finalDeadline, setFinalDeadline] = useState(project?.final_deadline || '');
  const [messages, setMessages] = useState([]);

  const eventsChannelRef = useRef(null);
  const tasksChannelRef = useRef(null);
  const messagesChannelRef = useRef(null);

  // load initial data when project changes
  useEffect(() => {
    if (!project || !authUser?.id) return;
    setSelectedId(project.id);

    const loadEvents = async () => {
      try {
        const { data, error } = await withRetry(() => withTimeout(
          supabase.from('project_events').select('*').eq('project_id', project.id).order('date', { ascending: true }),
          30000,
          '加载事件'
        ));
        if (error) throw error;
        setEvents(data || []);
      } catch (err) {
        console.error('加载事件失败:', err);
        setEvents([]);
      }
    };

    const loadFinal = () => {
      setFinalDeadline(project.final_deadline || '');
    };

    loadEvents();
    loadFinal();

    // subscribe to real-time updates
    if (eventsChannelRef.current) {
      try { supabase.removeChannel(eventsChannelRef.current); } catch (e) {}
      eventsChannelRef.current = null;
    }
    eventsChannelRef.current = supabase.channel(`project_events_${project.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_events', filter: `project_id=eq.${project.id}` }, (payload) => {
        const ev = payload.new || payload.old;
        if (payload.eventType === 'INSERT') setEvents(prev => [...prev, ev]);
        if (payload.eventType === 'UPDATE') setEvents(prev => prev.map(x => x.id === ev.id ? ev : x));
        if (payload.eventType === 'DELETE') setEvents(prev => prev.filter(x => x.id !== ev.id));
      })
      .subscribe();

    if (tasksChannelRef.current) {
      try { supabase.removeChannel(tasksChannelRef.current); } catch (e) {}
      tasksChannelRef.current = null;
    }
    tasksChannelRef.current = supabase.channel(`tasks_${project.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `project_id=eq.${project.id}` }, (payload) => {
        // TasksTab reloads when needed; could update shared state here.
      })
      .subscribe();

    if (messagesChannelRef.current) {
      try { supabase.removeChannel(messagesChannelRef.current); } catch (e) {}
      messagesChannelRef.current = null;
    }
    messagesChannelRef.current = supabase.channel(`project_messages_${project.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_messages', filter: `project_id=eq.${project.id}` }, (payload) => {
        const m = payload.new || payload.old;
        if (payload.eventType === 'INSERT') setMessages(prev => [...prev, m]);
        if (payload.eventType === 'UPDATE') setMessages(prev => prev.map(x => x.id === m.id ? m : x));
        if (payload.eventType === 'DELETE') setMessages(prev => prev.filter(x => x.id !== m.id));
      })
      .subscribe();

    return () => {
      try { if (eventsChannelRef.current) supabase.removeChannel(eventsChannelRef.current); } catch (e) {}
      try { if (tasksChannelRef.current) supabase.removeChannel(tasksChannelRef.current); } catch (e) {}
      try { if (messagesChannelRef.current) supabase.removeChannel(messagesChannelRef.current); } catch (e) {}
      eventsChannelRef.current = null; tasksChannelRef.current = null; messagesChannelRef.current = null;
    };
  }, [project?.id, supabase, authUser?.id]);

  const isOwner = !!(authUser && project && authUser.id === project.owner_id);

  const [members, setMembers] = useState([]);
  // TODO: 加载项目成员（可从 project_members 表或 profiles 中按关联查询）

  // 协议签署状态（发起/加入项目时强制签署）
  const [signed, setSigned] = useState(true);
  useEffect(() => {
    if (!project || !authUser || !supabase) { setSigned(true); return; }
    withRetry(() => withTimeout(
      supabase.from('project_agreements')
        .select('id')
        .eq('project_id', project.id)
        .eq('user_id', authUser.id)
        .maybeSingle(),
      30000,
      '加载协议状态'
    )).then(({ data, error }) => setSigned(!!data && !error));
  }, [project?.id, authUser?.id, supabase]);

  if (loading || profileLoading || myProjectIds === null) return <div style={{ padding: 24 }}>加载中...</div>;

  if (myProjects.length === 0) {
    return (
      <div style={{ padding: 24 }}>
        <h2>正在做的项目</h2>
        <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
          你还没有参与任何项目。去「项目列表」浏览项目并申请加入吧。
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: 24 }}>
      <h2>正在做的项目</h2>
      <div style={{ marginBottom: 12 }}>
        <label>选择项目：</label>
        <select value={project?.id || ''} onChange={e => setSelectedId(e.target.value)}>
          {myProjects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </div>

      {!signed ? (
        <AgreementSign project={project} supabase={supabase} authUser={authUser} onSigned={() => setSigned(true)} />
      ) : (
        <>
          <div style={{ marginBottom: 12 }}>
            <button onClick={() => setTab('calendar')} className={tab === 'calendar' ? 'active' : ''}>日历</button>
            <button onClick={() => setTab('tasks')} className={tab === 'tasks' ? 'active' : ''} style={{ marginLeft: 8 }}>任务分配</button>
            <button onClick={() => setTab('chat')} className={tab === 'chat' ? 'active' : ''} style={{ marginLeft: 8 }}>聊天</button>
            <button onClick={() => setTab('diary')} className={tab === 'diary' ? 'active' : ''} style={{ marginLeft: 8 }}>📔 日记</button>
            <button onClick={() => setTab('completion')} className={tab === 'completion' ? 'active' : ''} style={{ marginLeft: 8 }}>结项</button>
            <button onClick={() => setTab('applications')} className={tab === 'applications' ? 'active' : ''} style={{ marginLeft: 8 }}>申请</button>
            <button onClick={() => setTab('report')} className={tab === 'report' ? 'active' : ''} style={{ marginLeft: 8 }}>举报</button>
          </div>

          <div>
            {tab === 'calendar' && <CalendarTab project={project} isOwner={isOwner} events={events} setEvents={setEvents} finalDeadline={finalDeadline} setFinalDeadline={setFinalDeadline} supabase={supabase} authUser={authUser} />}
            {tab === 'tasks' && <TasksTab project={project} isOwner={isOwner} supabase={supabase} authUser={authUser} />}
            {tab === 'chat' && <ChatTab project={project} members={members} myProfile={profile} supabase={supabase} authUser={authUser} />}
            {tab === 'diary' && <DiaryTab project={project} isOwner={isOwner} supabase={supabase} authUser={authUser} myProfile={profile} />}
            {tab === 'completion' && <CompletionTab project={project} isOwner={isOwner} supabase={supabase} authUser={authUser} />}
            {tab === 'applications' && <ApplicationsTab project={project} isOwner={isOwner} supabase={supabase} />}
            {tab === 'report' && <ReportTab project={project} supabase={supabase} authUser={authUser} />}
          </div>
        </>
      )}
    </div>
  );
}
