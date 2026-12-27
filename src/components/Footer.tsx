import React from 'react';
import { AppRoute } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  navigate: (route: AppRoute) => void;
}

export function Footer({ navigate }: FooterProps) {
  return (
    <footer className="bg-[#F4F4F2] text-stone-600 border-t border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1 space-y-3">
            <BrandLogo variant="dark" size="sm" />
            <p className="text-sm text-stone-600 leading-relaxed">
              Your Route. Your Ride. Shared Expenses. Connecting neighbours and daily commuters along existing journeys.
            </p>
            <p className="text-xs text-stone-500 leading-relaxed">
              SeatSync facilitates non-commercial cost sharing of eligible travel expenses only.
            </p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-stone-900 mb-3">Platform</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigate('/find-ride')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Find a Ride
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/offer-ride')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Offer a Ride
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/signup')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Create Account
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/admin')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Administrator Portal
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-stone-900 mb-3">Information</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigate('/about')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/faq')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Frequently Asked Questions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/contact')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/safety-guidelines')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Safety Guidelines
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-stone-900 mb-3">Policies</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigate('/privacy')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/terms')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/community-guidelines')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Community Guidelines
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/cancellation-policy')} className="hover:text-[#0F766E] transition-colors cursor-pointer">
                  Cancellation Policy
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-stone-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
          <span>SeatSync · Community car seat-sharing for daily commutes</span>
          <span>Non-commercial expense sharing · Verify local vehicle insurance requirements</span>
        </div>
      </div>
    </footer>
  );
}
