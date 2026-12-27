import React, { useState } from 'react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { UserPublic, UserRole } from '../lib/types';
import { BrandLogo } from '../components/BrandLogo';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'forgot';
  navigate: (route: AppRoute) => void;
}

export function AuthPages({ mode, navigate }: AuthPagesProps) {
  const { setSession } = useAuth();

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>('seeker');

  // Forgot / Reset state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const redirectByRole = (user: UserPublic) => {
    if (user.role === 'provider') navigate('/provider-dashboard');
    else if (user.role === 'admin') navigate('/admin');
    else navigate('/seeker-dashboard');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      setSession(data.user, data.token);
      redirectByRole(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log in.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoRole: 'provider' | 'seeker') => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: demoRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Demo login failed.');
      setSession(data.user, data.token);
      redirectByRole(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login unavailable.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email: signupEmail,
          phone,
          password,
          confirmPassword,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed.');
      setSession(data.user, data.token);
      redirectByRole(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not process request.');
      setMessage(data.message);
      if (data.devResetCode) {
        setDevResetHint(data.devResetCode);
      }
      setResetStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail, resetCode, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reset password.');
      setMessage(data.message);
      setDevResetHint(null);
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#FAFAF9] py-12 px-4 sm:px-6 text-stone-900">
      <div className="max-w-md mx-auto bg-white rounded-xl border border-stone-200 p-7 sm:p-8 space-y-6">
        <div className="pb-3 border-b border-stone-100">
          <BrandLogo variant="dark" size="sm" />
        </div>

        {mode === 'login' && (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold text-stone-900">Sign in to SeatSync</h1>
              <p className="text-sm text-stone-600 mt-1">Access your Ride Provider or Ride Seeker dashboard.</p>
            </div>

            {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-stone-800 mb-1">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-stone-800 mb-1">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="text-[#0F766E] hover:underline font-semibold cursor-pointer"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="text-stone-500 hover:text-stone-900 cursor-pointer"
                >
                  Administrator login
                </button>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer disabled:opacity-60 transition-colors"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="pt-4 border-t border-stone-200 space-y-2.5">
              <div className="text-xs font-medium text-stone-500">Quick Evaluation Profiles (Sample Seed Data)</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('provider')}
                  className="py-2 px-3 text-xs font-semibold text-[#0F766E] bg-[#ECFDF5] hover:bg-[#dcfce7] rounded-lg border border-[#0F766E]/25 cursor-pointer transition-colors"
                >
                  Demo Provider
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('seeker')}
                  className="py-2 px-3 text-xs font-semibold text-[#0F766E] bg-[#ECFDF5] hover:bg-[#dcfce7] rounded-lg border border-[#0F766E]/25 cursor-pointer transition-colors"
                >
                  Demo Seeker
                </button>
              </div>
            </div>

            <p className="text-xs text-center text-stone-600">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                Sign Up
              </button>
            </p>
          </>
        )}

        {mode === 'signup' && (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold text-stone-900">Create your SeatSync account</h1>
              <p className="text-sm text-stone-600 mt-1">Join as a Ride Provider or Ride Seeker.</p>
            </div>

            {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

            <form onSubmit={handleSignup} className="space-y-4">
              <div>
                <span className="block text-sm font-medium text-stone-800 mb-1.5">Account Role</span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#FAFAF9] border border-stone-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setRole('seeker')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      role === 'seeker' ? 'bg-[#0F766E] text-white' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Ride Seeker
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('provider')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      role === 'provider' ? 'bg-[#0F766E] text-white' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Ride Provider
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="signup-name" className="block text-sm font-medium text-stone-800 mb-1">
                  Full name
                </label>
                <input
                  id="signup-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="signup-email" className="block text-sm font-medium text-stone-800 mb-1">
                  Email address
                </label>
                <input
                  id="signup-email"
                  type="email"
                  required
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="signup-phone" className="block text-sm font-medium text-stone-800 mb-1">
                  Mobile number
                </label>
                <input
                  id="signup-phone"
                  type="tel"
                  required
                  placeholder="+91 98490 00000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="signup-pass" className="block text-sm font-medium text-stone-800 mb-1">
                    Password
                  </label>
                  <input
                    id="signup-pass"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="signup-confirm" className="block text-sm font-medium text-stone-800 mb-1">
                    Confirm password
                  </label>
                  <input
                    id="signup-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer disabled:opacity-60 transition-colors"
              >
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>

            <p className="text-xs text-center text-stone-600">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                Login
              </button>
            </p>
          </>
        )}

        {mode === 'forgot' && (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold text-stone-900">Reset your password</h1>
              <p className="text-sm text-stone-600 mt-1">
                {resetStep === 'request'
                  ? 'Enter your registered email to generate a reset code.'
                  : 'Enter the reset code and choose a new password.'}
              </p>
            </div>

            {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}
            {message && (
              <div className="rounded-lg bg-[#ECFDF5] border border-[#0F766E]/30 p-3 text-sm text-stone-900">
                {message}
              </div>
            )}
            {devResetHint && (
              <div className="rounded-lg bg-[#ECFDF5] border border-[#0F766E]/25 p-3 text-xs text-stone-900">
                Development preview reset code (no SMTP configured):{' '}
                <span className="font-mono font-bold">{devResetHint}</span>
              </div>
            )}

            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-medium text-stone-800 mb-1">
                    Email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  {loading ? 'Sending...' : 'Request Reset Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                <div>
                  <label htmlFor="reset-code" className="block text-sm font-medium text-stone-800 mb-1">
                    Reset Code
                  </label>
                  <input
                    id="reset-code"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-pass" className="block text-sm font-medium text-stone-800 mb-1">
                    New Password (min 8 characters)
                  </label>
                  <input
                    id="reset-new-pass"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  {loading ? 'Updating...' : 'Reset Password'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => navigate('/login')}
              className="block w-full text-center text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
            >
              Back to Login
            </button>
          </>
        )}
      </div>
    </div>
  );
}
