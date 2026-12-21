import React, { useState, useEffect, useCallback } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { fetchMyNotifications, markNotificationReadApi } from '../../services/commerceApi';

export default function NotificationsTab() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMyNotifications();
      setNotes(Array.isArray(data) ? data : []);
    } catch {
      setNotes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    try {
      await markNotificationReadApi(id);
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center border border-[#D8D6D1] text-xs uppercase tracking-widest text-[#777777]">
        Loading notifications...
      </div>
    );
  }

  if (notes.length === 0) {
    return (
      <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-2">
        <Bell className="w-8 h-8 mx-auto text-[#777777]" />
        <p className="font-serif-editorial text-2xl text-[#777777]">No notifications yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {notes.map((n) => (
        <div
          key={n.id}
          className={`p-4 border flex justify-between items-start gap-4 text-xs ${
            n.is_read ? 'border-[#D8D6D1] bg-[#F7F7F5]' : 'border-[#000000] bg-[#EFEDE8]/50'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <strong className="text-[#000000]">{n.subject}</strong>
              {n.delivery_status === 'pending_email_config' && (
                <span className="text-[9px] uppercase border border-amber-300 bg-amber-50 text-amber-800 px-1.5 py-0.5">
                  In-app only
                </span>
              )}
            </div>
            <p className="text-[#333333]">{n.message}</p>
            <p className="text-[10px] text-[#777777]">
              {new Date(n.created_at).toLocaleString('en-IN')}
            </p>
          </div>
          {!n.is_read && (
            <button
              onClick={() => handleMarkRead(n.id)}
              className="p-1.5 border border-[#D8D6D1] hover:border-[#000000] shrink-0"
              title="Mark as read"
            >
              <CheckCheck className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
