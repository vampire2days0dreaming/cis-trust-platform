import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import { useStorage } from '../hooks/useStorage';
import { useProjects } from '../hooks/useProjects';

function Chat() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { authUser } = useSupabase();
  const { projects } = useProjects();
  const [messages, setMessages] = useStorage('cis.messages.v1', []);
  const [readNotifications, setReadNotifications] = useStorage('cis.notifications.read.v1', []);
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef(null);

  const chatId = searchParams.get('id');
  const chatType = searchParams.get('type');
  const currentChatId = chatId && chatType ? `${chatType}_${chatId}` : null;

  // 获取聊天目标信息
  const chatTarget = React.useMemo(() => {
    if (!chatId || !chatType) return null;
    if (chatType === 'project') {
      return projects.find(p => p.id === chatId);
    }
    return null;
  }, [chatId, chatType, projects]);

  // 获取当前聊天的消息
  const chatMessages = React.useMemo(() => {
    if (!currentChatId) return [];
    return messages.filter(m => m.chatId === currentChatId)
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  }, [messages, currentChatId]);

  // 滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // 标记为已读
  useEffect(() => {
    if (!currentChatId || !authUser) return;
    
    const currentUserId = authUser.id || authUser.email;
    const unreadIds = chatMessages
      .filter(m => m.senderId !== currentUserId)
      .map(m => m.id);
    
    if (unreadIds.length > 0) {
      setReadNotifications([...new Set([...readNotifications, ...unreadIds])]);
    }
  }, [currentChatId, chatMessages, authUser]);

  const formatTime = (date) => {
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  const sendMessage = () => {
    if (!inputValue.trim() || !currentChatId || !authUser) return;

    const newMessage = {
      id: crypto.randomUUID(),
      chatId: currentChatId,
      senderId: authUser.id || authUser.email,
      senderName: authUser.name || authUser.email,
      text: inputValue.trim(),
      timestamp: new Date().toISOString()
    };

    setMessages([...messages, newMessage]);
    setInputValue('');
  };

  if (!authUser) {
    return (
      <main className="container">
        <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
          <p style={{ color: 'var(--muted)', marginBottom: '20px' }}>请先登录</p>
          <button onClick={() => navigate('/')} className="primary">
            返回首页
          </button>
        </div>
      </main>
    );
  }

  if (!chatId || !chatType) {
    return (
      <main className="container">
        <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
          <p style={{ color: 'var(--muted)' }}>缺少聊天参数</p>
          <button onClick={() => navigate(-1)} className="primary">
            返回
          </button>
        </div>
      </main>
    );
  }

  const targetName = chatTarget ? chatTarget.title : '项目';
  const avatarText = '📋';

  return (
    <main className="container" style={{ maxWidth: '900px', margin: '20px auto' }}>
      <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 140px)', minHeight: '500px' }}>
        {/* 聊天头部 */}
        <div style={{
          padding: '16px 20px',
          background: 'var(--panel)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: 'var(--brand)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontWeight: '600',
            fontSize: '1.2rem'
          }}>
            {avatarText}
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>{targetName}</h3>
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>
              项目详情
            </p>
          </div>
        </div>

        {/* 消息列表 */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px',
          background: 'var(--bg)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}>
          {chatMessages.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--muted)', padding: '40px 20px', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div>
                <p>开始对话吧！</p>
                <p style={{ fontSize: '0.875rem', marginTop: '8px' }}>输入消息后按回车或点击发送按钮</p>
              </div>
            </div>
          ) : (
            chatMessages.map(msg => {
              const currentUserId = authUser.id || authUser.email;
              const isSent = msg.senderId === currentUserId;
              const senderName = msg.senderName || '用户';
              const avatarText = senderName.charAt(0).toUpperCase();

              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    gap: '12px',
                    maxWidth: '70%',
                    alignSelf: isSent ? 'flex-end' : 'flex-start',
                    flexDirection: isSent ? 'row-reverse' : 'row'
                  }}
                >
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: isSent ? 'var(--brand)' : 'var(--panel)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: isSent ? 'white' : 'var(--text)',
                    fontWeight: '600',
                    fontSize: '0.9rem',
                    flexShrink: 0
                  }}>
                    {avatarText}
                  </div>
                  <div style={{
                    background: isSent ? 'var(--brand)' : 'var(--panel)',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    color: isSent ? 'white' : 'var(--text)'
                  }}>
                    <p style={{ margin: 0, lineHeight: '1.5', wordWrap: 'break-word' }}>
                      {msg.text}
                    </p>
                    <div style={{
                      fontSize: '0.75rem',
                      color: isSent ? 'rgba(255, 255, 255, 0.8)' : 'var(--muted)',
                      marginTop: '4px'
                    }}>
                      {formatTime(msg.timestamp)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 输入区域 */}
        <div style={{
          padding: '16px 20px',
          background: 'var(--panel)',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          gap: '12px'
        }}>
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="输入消息..."
            rows={1}
            style={{
              flex: 1,
              padding: '12px 16px',
              border: '1px solid var(--border)',
              borderRadius: '24px',
              fontSize: '1rem',
              outline: 'none',
              resize: 'none',
              minHeight: '44px',
              maxHeight: '120px',
              background: '#0f1322',
              color: 'var(--text)'
            }}
          />
          <button
            onClick={sendMessage}
            className="primary"
            style={{
              padding: '12px 24px',
              borderRadius: '24px',
              fontWeight: '600',
              whiteSpace: 'nowrap'
            }}
          >
            发送
          </button>
        </div>
      </div>
    </main>
  );
}

export default Chat;




