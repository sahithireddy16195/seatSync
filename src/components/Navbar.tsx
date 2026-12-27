import React, { useState } from 'react';
import { Bell, Menu, X } from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  currentRoute: AppRoute;
  navigate: (route: AppRoute, anchor?: string) => void;
}

export function Navbar({ currentRoute, navigate }: NavbarProps) {
  const { user, unreadCount, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardRoute: AppRoute =
    user?.role === 'provider'
      ? '/provider-dashboard'
      : user?.role === 'admin'
        ? '/admin'
        : '/seeker-dashboard';

  const handleNav = (route: AppRoute, anchor?: string) => {
    setMobileOpen(false);
    navigate(route, anchor);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-200 text-stone-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('/')}
          aria-label="SeatSync Home"
          className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandLogo variant="dark" />
        </button>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7 text-sm font-medium text-stone-600">
          {[
            { label: 'Home', route: '/' as AppRoute },
            { label: 'Find a Ride', route: '/find-ride' as AppRoute },
            { label: 'Offer a Ride', route: '/offer-ride' as AppRoute },
            { label: 'How It Works', route: '/' as AppRoute, anchor: 'how-it-works' },
            { label: 'About', route: '/about' as AppRoute },
          ].map((item) => {
            const isActive = !item.anchor && currentRoute === item.route;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.route, item.anchor)}
                className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  isActive
                    ? 'border-[#0F766E] text-stone-900 font-semibold'
                    : 'border-transparent hover:text-stone-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {!user ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('/login')}
                className="text-sm font-medium text-stone-700 hover:text-stone-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer px-3 py-1.5"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => handleNav('/signup')}
                className="px-4 py-2 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label={`Notifications (${unreadCount} unread)`}
                onClick={() => handleNav('/notifications')}
                className="relative p-2 text-stone-600 hover:text-stone-900 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded bg-[#0F766E] text-white text-[11px] font-bold tabular-nums flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleNav(dashboardRoute)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.role === 'provider'
                  ? 'Driver Dashboard'
                  : user.role === 'admin'
                    ? 'Admin Console'
                    : 'My Rides'}
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  handleNav('/');
                }}
                className="text-sm font-medium text-stone-600 hover:text-stone-900 whitespace-nowrap shrink-0 cursor-pointer px-2 py-1.5"
              >
                Log out
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
          className="lg:hidden p-2.5 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100 cursor-pointer"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-1.5">
          {[
            { label: 'Home', route: '/' as AppRoute },
            { label: 'Find a Ride', route: '/find-ride' as AppRoute },
            { label: 'Offer a Ride', route: '/offer-ride' as AppRoute },
            { label: 'How It Works', route: '/' as AppRoute, anchor: 'how-it-works' },
            { label: 'About', route: '/about' as AppRoute },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.route, item.anchor)}
              className="block w-full text-left px-3.5 py-3 min-h-[44px] rounded-lg text-sm font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-3 border-t border-stone-200 flex flex-col gap-2">
            {!user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('/login')}
                  className="w-full py-3 min-h-[44px] px-4 text-sm font-semibold text-stone-800 bg-stone-100 rounded-lg cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/signup')}
                  className="w-full py-3 min-h-[44px] px-4 text-sm font-semibold text-white bg-stone-900 rounded-lg cursor-pointer"
                >
                  Sign up
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav(dashboardRoute)}
                  className="w-full py-3 min-h-[44px] px-4 text-sm font-semibold text-white bg-[#0F766E] rounded-lg cursor-pointer"
                >
                  Open Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/notifications')}
                  className="w-full py-3 min-h-[44px] px-4 text-sm font-medium text-stone-800 bg-stone-100 rounded-lg cursor-pointer"
                >
                  Notifications ({unreadCount} unread)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    handleNav('/');
                  }}
                  className="w-full py-3 min-h-[44px] px-4 text-sm font-medium text-red-700 border border-red-200 rounded-lg cursor-pointer"
                >
                  Log out
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
