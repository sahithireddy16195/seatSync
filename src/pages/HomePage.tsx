import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, MapPin, Navigation } from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { DynamicSeatDemo } from '../components/DynamicSeatDemo';
import { RouteMap3D } from '../components/RouteMap3D';
import { KNOWN_PLACES, resolvePlaceCoordinates } from '../lib/geo';
import { RouteStop } from '../lib/types';

interface HomePageProps {
  navigate: (route: AppRoute, anchor?: string) => void;
  onQuickSearch: (pickup: string, destination: string) => void;
}

const HERO_STOPS: RouteStop[] = [
  { name: 'Kukatpally', coords: { lat: 17.4849, lng: 78.4138 }, orderIndex: 0 },
  { name: 'KPHB Colony', coords: { lat: 17.4932, lng: 78.4017 }, orderIndex: 1 },
  { name: 'Miyapur', coords: { lat: 17.4968, lng: 78.3614 }, orderIndex: 2 },
  { name: 'Kondapur', coords: { lat: 17.4622, lng: 78.3568 }, orderIndex: 3 },
  { name: 'Madhapur', coords: { lat: 17.4483, lng: 78.3915 }, orderIndex: 4 },
  { name: 'Gachibowli', coords: { lat: 17.4401, lng: 78.3489 }, orderIndex: 5 },
];

const FAQ_ITEMS = [
  {
    q: 'Is SeatSync a taxi or commercial cab service?',
    a: 'No. SeatSync connects private car owners already making a planned trip with neighbours or commuters travelling the same way. Passenger contributions strictly offset eligible fuel and toll expenses.',
  },
  {
    q: 'How does partial route matching work?',
    a: 'If a driver is travelling from Kukatpally to Gachibowli via Miyapur and Kondapur, you can book only the leg you need—such as Kukatpally to Miyapur—while another rider books Kondapur to Gachibowli on the same seat.',
  },
  {
    q: 'How is my contribution calculated?',
    a: 'Your estimated share scales proportionally by distance and occupants: (Total eligible journey expenses × Your leg distance) ÷ (Total route distance × Total occupants including the driver).',
  },
  {
    q: 'Are drivers and vehicles verified before offering rides?',
    a: 'Uploaded driving licences, identity documents, and vehicle registration stay pending until reviewed by a SeatSync administrator.',
  },
  {
    q: 'What if I do not own a car or have a driving licence?',
    a: 'SeatSync is built for non-drivers, students, and single-car households who need an affordable seat on a corridor someone is already driving.',
  },
];

export function HomePage({ navigate, onQuickSearch }: HomePageProps) {
  const { user, apiFetch } = useAuth();
  const [heroPickup, setHeroPickup] = useState('Kukatpally');
  const [heroDest, setHeroDest] = useState('Miyapur');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contactForm, setContactForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactStatus, setContactStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [sendingContact, setSendingContact] = useState(false);

  const heroPickupMarker = useMemo(() => {
    const resolved = resolvePlaceCoordinates(heroPickup);
    return resolved ? { name: resolved.name, ...resolved.coords } : null;
  }, [heroPickup]);

  const heroDropoffMarker = useMemo(() => {
    const resolved = resolvePlaceCoordinates(heroDest);
    return resolved ? { name: resolved.name, ...resolved.coords } : null;
  }, [heroDest]);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(heroPickup.trim(), heroDest.trim());
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingContact(true);
    setContactStatus(null);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactStatus({
        type: 'ok',
        text: 'Thank you. Your message has been received and our team will follow up shortly.',
      });
      setContactForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setContactStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit message.',
      });
    } finally {
      setSendingContact(false);
    }
  };

  return (
    <div className="bg-[#FAFAF9] text-stone-900">
      {/* 1. Grounded Daylight Split Hero with Live Google Maps Corridor */}
      <section className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-medium text-[#0F766E]">
                Community car seat-sharing · Hyderabad corridors
              </p>
              <h1
                className="font-display font-bold text-stone-900 tracking-tight leading-[1.1] max-w-xl"
                style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.25rem)', textWrap: 'balance' }}
              >
                Share the drive when someone’s already going your way.
              </h1>
              <p className="text-base text-stone-600 leading-relaxed max-w-lg">
                Connect with neighbours and daily commuters who have vacant seats on planned drives. Built for students, single-car households, and office commuters splitting fuel and tolls fairly.
              </p>

              {/* Clean Search Bar */}
              <form
                onSubmit={handleQuickSearchSubmit}
                className="rounded-xl bg-[#FAFAF9] border border-stone-200 p-2.5 sm:p-3"
              >
                <datalist id="home-places">
                  {KNOWN_PLACES.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.area}
                    </option>
                  ))}
                </datalist>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-4 relative">
                    <label htmlFor="hero-pickup" className="sr-only">
                      Pickup location
                    </label>
                    <MapPin className="w-4 h-4 text-[#0F766E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="hero-pickup"
                      list="home-places"
                      value={heroPickup}
                      onChange={(e) => setHeroPickup(e.target.value)}
                      placeholder="Pickup stop"
                      className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 placeholder:text-stone-400 pl-9 pr-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-4 relative">
                    <label htmlFor="hero-dest" className="sr-only">
                      Destination
                    </label>
                    <Navigation className="w-4 h-4 text-[#0F766E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="hero-dest"
                      list="home-places"
                      value={heroDest}
                      onChange={(e) => setHeroDest(e.target.value)}
                      placeholder="Destination"
                      className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 placeholder:text-stone-400 pl-9 pr-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Find a Ride
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-5 pt-1 text-sm">
                <button
                  type="button"
                  onClick={() => navigate('/offer-ride')}
                  className="font-semibold text-stone-900 hover:text-[#0F766E] underline underline-offset-4 decoration-stone-300 hover:decoration-[#0F766E] transition-colors cursor-pointer"
                >
                  Offer vacant seats on your drive
                </button>
                {!user && (
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="font-medium text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
                  >
                    Try demo account →
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <RouteMap3D
                stops={HERO_STOPS}
                passengerPickup={heroPickupMarker}
                passengerDropoff={heroDropoffMarker}
                matchedPickupStopName="Kukatpally"
                matchedDropoffStopName="Miyapur"
                maxDetourKm={4.5}
                heightClass="h-[340px] lg:h-[400px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Segment Seat Allocation */}
      <section id="how-it-works" className="py-16 lg:py-20 bg-[#FAFAF9] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <DynamicSeatDemo />
        </div>
      </section>

      {/* 3. Real-World Story + Hairline-Divided Mechanics (No box-in-box clutter) */}
      <section className="py-16 lg:py-20 bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 relative overflow-hidden bg-stone-900 text-white rounded-xl p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <img
                src="/src/assets/images/about_community_ride_1798359251573.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-900/80 to-stone-900/60 pointer-events-none"
              />
              <div className="relative z-10 space-y-3">
                <p className="text-xs font-semibold text-[#6EE7B7]">Why SeatSync exists</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  Built for single-car households, campuses, and daily corridors
                </h2>
                <p className="text-sm text-stone-200 leading-relaxed">
                  When one family member takes the car to work, students and non-drivers often end up paying surge cab fares—even while neighbours commute down the same road with empty seats.
                </p>
              </div>
              <div className="relative z-10 pt-4 border-t border-white/15 flex items-center justify-between gap-4 text-xs text-stone-200">
                <span>Shared daily commutes</span>
                <span className="font-medium text-[#6EE7B7]">Non-commercial cost sharing</span>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between">
              <div className="divide-y divide-stone-200 border-y border-stone-200">
                <div className="py-5 first:pt-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
                  <div className="space-y-1 max-w-lg">
                    <h3 className="font-display text-base font-bold text-stone-900">
                      01. Proportional fuel &amp; toll formula
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      Every contribution is calculated before you book: (Eligible trip expenses × Your distance) ÷ (Total route distance × Total occupants).
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#0F766E] shrink-0">
                    Transparent split
                  </span>
                </div>

                <div className="py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
                  <div className="space-y-1 max-w-lg">
                    <h3 className="font-display text-base font-bold text-stone-900">
                      02. Partial-corridor matching on Google Maps
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      We score direction alignment, driver detour limits, luggage space, and leg-by-leg seat availability so you only request rides that genuinely fit.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-stone-500 shrink-0">
                    Detour-bounded
                  </span>
                </div>

                <div className="py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
                  <div className="space-y-1 max-w-lg">
                    <h3 className="font-display text-base font-bold text-stone-900">
                      03. Recurring weekday commutes
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      Regular drivers can publish a whole week of morning and evening rides from one schedule and approve each passenger request individually.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-stone-500 shrink-0">
                    One-click schedule
                  </span>
                </div>

                <div className="py-5 last:pb-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
                  <div className="space-y-1 max-w-lg">
                    <h3 className="font-display text-base font-bold text-stone-900">
                      04. Privacy-safe public corridors
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      Public search results show corridor stops and agreed pickup landmarks—never private home street addresses.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-stone-500 shrink-0">
                    Landmark pickup
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Drivers vs Riders (Clean Two-Column Split) */}
      <section className="py-16 lg:py-20 bg-[#FAFAF9] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-xl border border-stone-200 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
            <div className="p-8 sm:p-10 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#0F766E]">For car owners &amp; household drivers</p>
                <h3 className="font-display text-2xl font-bold text-stone-900">Share vacant seats on planned drives</h3>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Offset fuel and toll costs on trips you already take without turning your commute into commercial driving.
                </p>
                <ul className="space-y-2 pt-2 text-sm text-stone-700">
                  <li>· Multi-step ride builder with live Google Maps corridor preview</li>
                  <li>· Full approval control over every incoming passenger request</li>
                  <li>· Automated recurring weekday schedules &amp; seat capacity caps</li>
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => navigate('/offer-ride')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-lg transition-colors cursor-pointer"
                >
                  Post a Planned Journey
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 sm:p-10 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#0F766E]">For students, commuters &amp; non-drivers</p>
                <h3 className="font-display text-2xl font-bold text-stone-900">Find reliable seats along your route</h3>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Discover affordable daily rides along your corridor—even when you only need a partial stretch of someone’s journey.
                </p>
                <ul className="space-y-2 pt-2 text-sm text-stone-700">
                  <li>· Leg-by-leg seat availability &amp; transparent ₹ estimates</li>
                  <li>· Verified driver profiles and vehicle details before booking</li>
                  <li>· Saved routes, trip status tracking, and emergency share tools</li>
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => navigate('/find-ride')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors cursor-pointer"
                >
                  Search Matching Rides
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Safety & Accountability (Subtle Vehicle Background + Unboxed Columns) */}
      <section className="relative overflow-hidden py-16 lg:py-20 bg-[#FAFAF9] border-b border-stone-200">
        <img
          src="/src/assets/images/safety_trust_vehicle_1798359252029.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-18 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#FAFAF9]/92 via-[#FAFAF9]/85 to-[#FAFAF9]/94 pointer-events-none"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-semibold text-[#0F766E]">Safety &amp; accountability</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Verified members, private addresses, and community standards
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
            {[
              {
                title: 'Admin-reviewed verification',
                desc: 'Identity, driving licence, and vehicle documents stay pending until reviewed by an administrator.',
              },
              {
                title: 'Privacy-first locations',
                desc: 'Exact home addresses stay private; rides display public corridor stops and agreed pickup landmarks.',
              },
              {
                title: 'Trip summary & SOS sharing',
                desc: 'Share trip details with trusted emergency contacts quickly (note: prototype SOS prepares share details without dialling emergency services).',
              },
              {
                title: 'Mutual ratings & blocking',
                desc: 'Post-trip reviews, incident reporting, and personal blocklists keep community accountability clear.',
              },
            ].map((item) => (
              <div key={item.title} className="border-t border-stone-300 pt-4 space-y-1.5">
                <div className="font-display font-bold text-stone-900">{item.title}</div>
                <p className="text-stone-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Compact Two-Column FAQ & Contact */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-sm font-semibold text-[#0F766E] mb-1.5">Questions</p>
              <h2 className="font-display text-2xl font-bold text-stone-900">
                Frequently asked questions
              </h2>
            </div>
            <div className="divide-y divide-stone-200 border-y border-stone-200">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left font-display text-sm sm:text-base font-semibold text-stone-900 hover:text-[#0F766E] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 shrink-0 text-[#0F766E]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 text-stone-400" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="pb-4 text-sm text-stone-600 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6">
            <form onSubmit={handleContactSubmit} className="bg-[#FAFAF9] rounded-xl border border-stone-200 p-6 sm:p-7 space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#0F766E]">Contact SeatSync</p>
                <h2 className="font-display text-xl font-bold text-stone-900">
                  Campus partnerships, safety, or policy questions
                </h2>
              </div>

              {contactStatus && (
                <div
                  className={`rounded-lg p-3 text-sm border ${
                    contactStatus.type === 'ok'
                      ? 'bg-[#ECFDF5] border-[#0F766E]/30 text-stone-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {contactStatus.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="home-contact-name" className="block text-xs font-semibold text-stone-700 mb-1">
                    Your name
                  </label>
                  <input
                    id="home-contact-name"
                    required
                    value={contactForm.name}
                    onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="home-contact-email" className="block text-xs font-semibold text-stone-700 mb-1">
                    Email address
                  </label>
                  <input
                    id="home-contact-email"
                    type="email"
                    required
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="home-contact-subject" className="block text-xs font-semibold text-stone-700 mb-1">
                  Subject
                </label>
                <input
                  id="home-contact-subject"
                  value={contactForm.subject}
                  onChange={(e) => setContactForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="e.g., Campus commute question"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="home-contact-msg" className="block text-xs font-semibold text-stone-700 mb-1">
                  Message
                </label>
                <textarea
                  id="home-contact-msg"
                  required
                  rows={3}
                  value={contactForm.message}
                  onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={sendingContact}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-lg cursor-pointer disabled:opacity-60 transition-colors"
              >
                {sendingContact ? 'Sending...' : 'Send message'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
