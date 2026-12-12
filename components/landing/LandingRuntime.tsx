'use client';

import { useEffect, useLayoutEffect } from 'react';

export function LandingRuntime() {
  useLayoutEffect(() => {
    const wrapper = document.getElementById('landing-root');
    if (wrapper) {
      wrapper.setAttribute('data-js', 'true');
    }
  }, []);

  useEffect(() => {
    const yrEl = document.getElementById('yr');
    if (yrEl) {
      yrEl.textContent = String(new Date().getFullYear());
    }

    const nodes = document.querySelectorAll('.rv');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('in');
              io.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.18, rootMargin: '0px 0px -6% 0px' }
      );
      nodes.forEach((n) => io.observe(n));
      return () => io.disconnect();
    } else {
      nodes.forEach((n) => n.classList.add('in'));
    }
  }, []);

  return null;
}

export function FooterYear() {
  return <span id="yr">2026</span>;
}
