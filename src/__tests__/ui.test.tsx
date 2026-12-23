import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { BoardPreview } from '../components/BoardPreview';
import { HomeScreen } from '../screens/HomeScreen';
import { ModesScreen } from '../screens/ModesScreen';

const t = ar as unknown as Parameters<typeof HomeScreen>[0]['t'];

describe('Phase 1 screens (Arabic by default)', () => {
  it('home shows the brand, CTAs and the online entry (Phase 3.7B)', () => {
    render(<HomeScreen t={t} onNavigate={() => undefined} />);
    expect(screen.getByText(ar.heroTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(ar.heroCtaPlay) })).toBeInTheDocument();
    // Phase 3.7B: online is a real (local-transport) hub entry, honestly badged in-app.
    expect(screen.getByRole('button', { name: new RegExp(ar.onlineTitle) })).toBeInTheDocument();
  });

  it('modes screen opens local + CPU setup (Phase 3); ladder/online cards are actionable (3.6C/3.7B)', () => {
    render(<ModesScreen t={t} onNavigate={() => undefined} />);
    expect(screen.getAllByRole('button', { name: new RegExp(ar.openSetup) })).toHaveLength(2);
    expect(screen.getByText(ar.modeOnlineTitle)).toBeInTheDocument();
  });

  it('board preview is decorative with an accessible label', () => {
    render(<BoardPreview />);
    expect(screen.getByRole('img', { name: /board preview/i })).toBeInTheDocument();
  });
});
