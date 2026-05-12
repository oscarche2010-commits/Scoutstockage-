import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  Check, 
  Trash2, 
  Calendar, 
  Wrench, 
  AlertCircle,
  X,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { notificationService, Notification, NotificationType } from '../../services/notificationService';
import { auth } from '../../lib/firebase';

interface NotificationBellProps {
  userId: string;
  onNavigate?: (view: string) => void;
  className?: string;
}

export const NotificationBell = ({ userId, onNavigate, className }: NotificationBellProps) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const unsub = notificationService.subscribe(userId, setNotifications);
    return () => unsub();
  }, [userId]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case NotificationType.EVENT_ACCEPTED: return <Calendar className="w-4 h-4 text-emerald-500" />;
      case NotificationType.EVENT_REJECTED: return <AlertCircle className="w-4 h-4 text-red-500" />;
      case NotificationType.EVENT_REQUESTED: return <Calendar className="w-4 h-4 text-orange-500" />;
      case NotificationType.ITEM_DEFECTIVE: return <Wrench className="w-4 h-4 text-amber-500" />;
      case NotificationType.ITEM_REPAIRED: return <Check className="w-4 h-4 text-emerald-500" />;
      case NotificationType.ITEM_ADDED: return <Check className="w-4 h-4 text-blue-500" />;
      default: return <Bell className="w-4 h-4 text-slate-500" />;
    }
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead(userId, notifications);
  };

  const handleNotificationClick = async (n: Notification) => {
    // 1. Mark as read (optional since we're deleting, but good practice)
    if (!n.read) await notificationService.markAsRead(n.id);
    
    // 2. Redirect if link exists
    if (n.link && onNavigate) {
      onNavigate(n.link);
    }

    // 3. Delete the notification
    await notificationService.delete(n.id);

    // 4. Close the popover
    setIsOpen(false);
  };

  return (
    <div className={`relative ${className || ''}`}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className={`
          relative p-3 rounded-xl transition-all group
          ${isOpen ? 'bg-slate-800 text-orange-500' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}
        `}
      >
        <motion.div
          animate={unreadCount > 0 ? {
            rotate: [0, -10, 10, -10, 10, 0],
            transition: { repeat: Infinity, duration: 2, repeatDelay: 1 }
          } : {}}
        >
          <Bell className="w-5 h-5" />
        </motion.div>
        
        {unreadCount > 0 && (
          <>
            <motion.span 
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-orange-600 text-white text-[9px] font-black flex items-center justify-center rounded-full border-2 border-brand-side z-10 shadow-[0_0_10px_rgba(234,88,12,0.5)]"
            >
              {unreadCount}
            </motion.span>
            <motion.span 
              animate={{ scale: [1, 2, 1], opacity: [0.6, 0, 0.6] }}
              transition={{ repeat: Infinity, duration: 2, ease: "easeOut" }}
              className="absolute top-1 right-1 w-[18px] h-[18px] bg-orange-500 rounded-full z-0"
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute bottom-full mb-4 left-0 w-80 bg-brand-card border border-slate-800 rounded-3xl shadow-2xl z-50 overflow-hidden"
            >
              <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white">Alertes & Notifications</h3>
                {unreadCount > 0 && (
                  <button 
                    onClick={handleMarkAllRead}
                    className="text-[9px] font-black uppercase text-orange-500 hover:text-orange-400"
                  >
                    Tout marquer lu
                  </button>
                )}
              </div>

              <div className="max-h-96 overflow-y-auto scrollbar-hide py-2">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center">
                    <Bell className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Silence radio</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div 
                      key={n.id}
                      onClick={() => handleNotificationClick(n)}
                      className={`
                        p-4 border-b border-white/[0.02] last:border-0 hover:bg-white/[0.02] transition-colors relative group cursor-pointer
                        ${!n.read ? 'bg-orange-500/[0.02]' : 'opacity-60'}
                      `}
                    >
                      <div className="flex gap-3">
                        <div className={`
                          w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0
                          ${!n.read ? 'bg-orange-500/10 border border-orange-500/20' : 'bg-slate-900 border border-slate-800'}
                        `}>
                          {getIcon(n.type)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black uppercase text-white truncate">{n.title}</span>
                            <span className="text-[8px] font-bold text-slate-600 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {n.createdAt && typeof n.createdAt.toDate === 'function' 
                                ? formatDistanceToNow(n.createdAt.toDate(), { addSuffix: true, locale: fr }) 
                                : 'À l\'instant'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {n.message}
                          </p>
                        </div>
                        {!n.read && (
                          <div className="w-1.5 h-1.5 rounded-full bg-orange-600 mt-1" />
                        )}
                      </div>
                      
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          notificationService.delete(n.id);
                        }}
                        className="absolute top-2 right-2 p-1 text-slate-700 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {notifications.length > 0 && (
                <div className="p-3 border-t border-slate-800 bg-slate-950/40 text-center">
                   <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">
                     Historique limité aux 50 dernières alertes
                   </p>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
