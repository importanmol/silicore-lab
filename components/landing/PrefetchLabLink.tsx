'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface PrefetchLabLinkProps {
  className?: string;
  children: React.ReactNode;
}

export default function PrefetchLabLink({ className, children }: PrefetchLabLinkProps) {
  const router = useRouter();
  const prefetchedRef = useRef(false);

  const handlePrefetch = () => {
    if (prefetchedRef.current) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    prefetchedRef.current = true;
    router.prefetch('/lab');
  };

  return (
    <Link
      href="/lab"
      prefetch={false}
      onMouseEnter={handlePrefetch}
      onFocus={handlePrefetch}
      className={className}
    >
      {children}
    </Link>
  );
}
