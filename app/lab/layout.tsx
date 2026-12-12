import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Silicore Lab: 3D breadboard and truth table simulator',
  description:
    'Interactive 3D Vinytics DL-ADTKP Digital Electronics Trainer Kit simulator with draggable jumper wires, logic-gate ICs, live Boolean truth tables, and voice guide.',
  alternates: {
    canonical: '/lab',
  },
};

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return children;
}
