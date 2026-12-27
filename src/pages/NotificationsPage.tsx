import React from 'react';
import { Bell, Check } from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';

export function NotificationsPage({ navigate }: { navigate: (r: AppRoute) => void }) {
  const { user, notifications, markNotificationRead, markAllNotificationsRead } = useAuth();

  if (!user) {
    return (
      <div className="min-h-[60vh] bg-[#FAFAF9] py-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white text-stone-900 rounded-xl border border-stone-200 p-8 space-y-4">
          <h1 className="font-display text-xl font-bold">In-App Notifications</h1>
          <p className="text-sm text-stone-600">
            Sign in to view booking updates, approvals, cancellations, and departure reminders.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
          >
            Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FAFAF9] min-h-screen py-8 text-stone-900">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#0F766E]" />
            <h1 className="font-display text-2xl font-bold text-stone-900">Notifications</h1>
          </div>
          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 text-[#0F766E]" /> Mark All Read
            </button>
          )}
        </div>

        <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-600">
              No notifications yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${
                  n.read ? 'bg-white' : 'bg-[#ECFDF5]/60'
                }`}
              >
                <div className="space-y-1">
                  <div className="text-xs font-bold text-stone-900">{n.title}</div>
                  <p className="text-sm text-stone-700">{n.message}</p>
                  <div className="text-[11px] text-stone-500 tabular-nums">
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(n.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg shrink-0 cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
