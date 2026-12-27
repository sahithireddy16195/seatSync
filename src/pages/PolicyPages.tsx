import React, { useState } from 'react';
import { AppRoute } from '../context/AuthContext';

export type PolicySlug =
  | 'about'
  | 'contact'
  | 'faq'
  | 'privacy'
  | 'terms'
  | 'community-guidelines'
  | 'cancellation-policy'
  | 'safety-guidelines';

export function PolicyPages({ slug, navigate }: { slug: PolicySlug; navigate: (r: AppRoute) => void }) {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState<string | null>(null);

  const handleContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setStatus(data.message || data.error);
    if (res.ok) setForm({ name: '', email: '', subject: '', message: '' });
  };

  const CONTENT: Record<Exclude<PolicySlug, 'contact'>, { title: string; subtitle: string; sections: { heading: string; body: string }[] }> = {
    about: {
      title: 'About SeatSync',
      subtitle: 'Your Route. Your Ride. Shared Expenses.',
      sections: [
        {
          heading: 'Why We Built SeatSync',
          body: 'Countless households share a single car, meaning students, non-drivers, and daily commuters often depend on expensive cabs or multi-transfer transit while neighbours drive along the same road with empty seats. SeatSync connects existing journeys so vacant seats get used responsibly.',
        },
        {
          heading: 'Lawful Non-Commercial Expense Sharing',
          body: 'SeatSync is not a taxi or ride-hailing service. Drivers only post journeys they already plan to take, and passenger contributions strictly offset eligible fuel and toll expenses proportionally. SeatSync does not claim regulatory carrier licensing or provide commercial insurance coverage; all participants must maintain valid private motor insurance and comply with local transport laws.',
        },
      ],
    },
    faq: {
      title: 'Frequently Asked Questions',
      subtitle: 'Clear answers about matching, dynamic seats, and expense sharing',
      sections: [
        {
          heading: 'Can I book only part of a driver’s route?',
          body: 'Yes. SeatSync supports partial corridor matching and dynamic segment seat allocation so separate passengers can share non-overlapping segments of the same vehicle.',
        },
        {
          heading: 'Are contribution amounts fixed fares?',
          body: 'No. Contributions are transparent estimates calculated from eligible fuel and toll expenses divided proportionally across passenger distance and vehicle occupants.',
        },
        {
          heading: 'How does verification work?',
          body: 'Submitting an ID, driving licence, or vehicle registration marks the request Pending. Only an authorized administrator can mark a document Verified after review.',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      subtitle: 'How SeatSync protects personal and location details',
      sections: [
        {
          heading: 'PII & Address Protection',
          body: 'SeatSync never publishes exact home addresses, personal identity documents, or private phone numbers on public ride search results. Only corridor stop names and agreed landmark notes are visible until a ride is confirmed.',
        },
        {
          heading: 'Data Handling & Retention',
          body: 'Passwords are salted and hashed with cryptographic scrypt on the server and are never stored in plaintext. Verification documents are restricted to the owner and authorized administrators.',
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      subtitle: 'Platform rules for non-commercial shared journeys',
      sections: [
        {
          heading: 'Eligibility & Lawful Use',
          body: 'SeatSync facilitates community cost sharing on already-planned private trips. Ride providers must hold a valid driving licence, vehicle registration, and insurance compliant with regional motor vehicle laws.',
        },
        {
          heading: 'No Automated Payments or Commercial Profit',
          body: 'Estimated contributions are settled transparently between participants according to published cost-sharing guidelines. SeatSync does not warrant or provide commercial passenger liability coverage.',
        },
      ],
    },
    'community-guidelines': {
      title: 'Community Guidelines',
      subtitle: 'Respect, punctuality, and transparency on every ride',
      sections: [
        {
          heading: 'Punctuality & Communication',
          body: 'Arrive at agreed corridor pickup landmarks 5 minutes early and update participants promptly if traffic or schedule changes arise.',
        },
        {
          heading: 'Zero Tolerance for Harassment',
          body: 'Respectful conduct is mandatory. Members can block or report inappropriate behaviour at any time for administrator review.',
        },
      ],
    },
    'cancellation-policy': {
      title: 'Cancellation & Reliability Policy',
      subtitle: 'Fair notice and immediate seat release',
      sections: [
        {
          heading: 'Passenger & Driver Cancellations',
          body: 'Cancelling a booking immediately releases reserved segment seats so other commuters can book that leg. Both drivers and passengers must provide a clear cancellation reason, and affected users are notified automatically.',
        },
        {
          heading: 'No Automatic Penalties',
          body: 'SeatSync tracks reliability transparently without imposing automated financial penalties.',
        },
      ],
    },
    'safety-guidelines': {
      title: 'Safety Guidelines',
      subtitle: 'Practical steps before and during every shared commute',
      sections: [
        {
          heading: 'Verify Vehicle & Profile Details',
          body: 'Before boarding, confirm the driver’s name, verification badge, and vehicle registration plate match your confirmed booking.',
        },
        {
          heading: 'Emergency Contacts & SOS Prototype Notice',
          body: 'Keep an emergency contact saved in your profile and share trip summaries before departing. Note that in the SeatSync prototype, the SOS panel prepares trip details for sharing and does not automatically dial emergency services.',
        },
      ],
    },
  };

  if (slug === 'contact') {
    return (
      <div className="bg-[#FAFAF9] min-h-screen py-12 px-4 text-stone-900">
        <div className="max-w-2xl mx-auto bg-white rounded-xl border border-stone-200 p-8 space-y-6">
          <div className="border-b border-stone-200 pb-4">
            <h1 className="font-display text-2xl font-bold text-stone-900">Contact SeatSync</h1>
            <p className="text-sm text-stone-600 mt-1">
              Send questions regarding verification, safety, or community guidelines.
            </p>
          </div>
          {status && (
            <div className="rounded-lg bg-[#ECFDF5] border border-[#0F766E]/30 p-3 text-sm text-stone-900">{status}</div>
          )}
          <form onSubmit={handleContact} className="space-y-4">
            <input
              required
              placeholder="Your Name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
            />
            <input
              placeholder="Subject"
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={4}
              placeholder="Message"
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
            >
              Send Message
            </button>
          </form>
        </div>
      </div>
    );
  }

  const page = CONTENT[slug];

  return (
    <div className="bg-[#FAFAF9] min-h-screen py-12 px-4 text-stone-900">
      <div className="max-w-3xl mx-auto bg-white rounded-xl border border-stone-200 overflow-hidden">
        <div className="bg-white border-b border-stone-200 px-8 py-6">
          <p className="text-xs font-semibold text-[#0F766E] mb-1">SeatSync Documentation</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900">{page.title}</h1>
          <p className="text-sm text-stone-600 mt-1">{page.subtitle}</p>
        </div>
        <div className="p-8 space-y-6">
          <div className="divide-y divide-stone-200 space-y-6">
            {page.sections.map((s) => (
              <div key={s.heading} className="space-y-2 pt-6 first:pt-0">
                <h2 className="font-display text-lg font-bold text-stone-900">{s.heading}</h2>
                <p className="text-sm text-stone-600 leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="pt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
            >
              ← Return to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
