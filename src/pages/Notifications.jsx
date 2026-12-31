import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import { useStorage } from '../hooks/useStorage';

function Notifications() {
  const navigate = useNavigate();
  const { authUser } = useSupabase();
  const [messages] = useStorage('cis.messages.v1', []);
  const [readNotifications, setReadNotifications] = useStorage('cis.notifications.read.v1', []);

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
    return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const getChatTypeFromChatId = (chatId) => {
    if (chatId.startsWith('profile_')) {
      return { type: 'profile', id: chatId.replace('profile_', '') };
    } else if (chatId.startsWith('project_')) {
      return { type: 'project', id: chatId.replace('project_', '') };
    }
    return null;
  };

  // 获取通知列表
  const notifications = React.useMemo(() => {
    if (!authUser) return [];
    
    const currentUserId = authUser.id || authUser.email;
    const userChats = new Map();

    messages.forEach(msg => {
      if (msg.senderId !== currentUserId) {
        if (!userChats.has(msg.chatId)) {
          userChats.set(msg.chatId, {
            chatId: msg.chatId,
            lastMessage: msg,
            unreadCount: 0
          });
        } else {
          const chat = userChats.get(msg.chatId);
          if (new Date(msg.timestamp) > new Date(chat.lastMessage.timestamp)) {
            chat.lastMessage = msg;
          }
        }
      }
    });

    // 计算未读数量
    userChats.forEach((chat) => {
      chat.unreadCount = messages.filter(m =>
        m.chatId === chat.chatId &&
        m.senderId !== currentUserId &&
        !readNotifications.includes(m.id)
      ).length;
    });

    return Array.from(userChats.values())
      .sort((a, b) => new Date(b.lastMessage.timestamp) - new Date(a.lastMessage.timestamp));
  }, [messages, authUser, readNotifications]);

  const handleNotificationClick = (notification) => {
    const chatType = getChatTypeFromChatId(notification.chatId);
    if (!chatType) return;

    // 标记为已读
    const chatMessages = messages.filter(m => m.chatId === notification.chatId);
    const unreadIds = chatMessages
      .filter(m => m.senderId !== (authUser?.id || authUser?.email))
      .map(m => m.id);
    setReadNotifications([...new Set([...readNotifications, ...unreadIds])]);

    // 跳转到聊天页面
    navigate(`/chat?type=${chatType.type}&id=${chatType.id}`);
  };

  if (!authUser) {
    return (
      <main className="container">
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <div style={{ fontSize: '64px', marginBottom: '16px', opacity: 0.5 }}>🔒</div>
          <p style={{ color: 'var(--muted)', marginBottom: '20px' }}>请先登录</p>
          <button onClick={() => navigate('/')} className="primary">
            返回首页
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: '800px', margin: '20px auto' }}>
      {notifications.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <div style={{ fontSize: '64px', marginBottom: '16px', opacity: 0.5 }}>📭</div>
          <p style={{ color: 'var(--muted)' }}>暂无消息</p>
        </div>
      ) : (
        <div>
          {notifications.map(notification => {
            const chatType = getChatTypeFromChatId(notification.chatId);
            if (!chatType) return null;

            const senderName = notification.lastMessage.senderName || '用户';
            const avatarText = senderName.charAt(0).toUpperCase();
            const isUnread = notification.unreadCount > 0;

            return (
              <div
                key={notification.chatId}
                className="card"
                onClick={() => handleNotificationClick(notification)}
                style={{
                  padding: '16px 20px',
                  marginBottom: '12px',
                  cursor: 'pointer',
                  borderLeft: isUnread ? '4px solid var(--brand)' : '4px solid transparent',
                  background: isUnread ? 'rgba(122, 162, 255, 0.05)' : undefined,
                  position: 'relative'
                }}
              >
                {isUnread && (
                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    width: '8px',
                    height: '8px',
                    background: 'var(--bad)',
                    borderRadius: '50%'
                  }} />
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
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
                    fontSize: '1.1rem'
                  }}>
                    {avatarText}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '600', marginBottom: '4px' }}>{senderName}</div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
                      {chatType.type === 'profile' ? '人才档案' : '项目邀请'}
                    </div>
                  </div>
                </div>
                <div style={{
                  color: 'var(--muted)',
                  fontSize: '0.9rem',
                  lineHeight: '1.5',
                  marginTop: '8px',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}>
                  {notification.lastMessage.text}
                </div>
                <div style={{
                  fontSize: '0.75rem',
                  color: 'var(--muted)',
                  marginTop: '8px'
                }}>
                  {formatTime(notification.lastMessage.timestamp)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default Notifications;




