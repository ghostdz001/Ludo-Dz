import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { ModesScreen } from '../screens/ModesScreen';
import { Badge } from '../components/ui';

/**
 * Phase 3.15 — modes cards must not squeeze their text on phones.
 * Regression (seen on the live iPhone deployment): the card row was
 * [icon | text flex-1 | CTA shrink-0], leaving ~90px for the text on
 * a 390px phone — title/badge/description wrapped word-per-line.
 * The description now spans the full card width and the CTA is a
 * own row under the text at natural width (Phase 3.16, per
 * on-device feedback: the button should be normal, not wide).
 */
describe('Phase 3.15 — modes card phone layout', () => {
  it('keeps the description out of the squeezed title column and puts a normal-width CTA under the text', () => {
    render(<ModesScreen t={ar} onNavigate={vi.fn()} />);
    expect(screen.getByText(ar.modeLocalTitle)).toBeTruthy();

    const desc = screen.getByText(ar.modeLocalDesc);
    // Not trapped inside the min-w-0 icon-row column next to the CTA.
    expect(desc.closest('.min-w-0')).toBeNull();

    const cta = screen.getAllByRole('button', { name: new RegExp(ar.openSetup) })[0];
    expect(cta.className).toContain('self-start');
    expect(cta.className).not.toContain('w-full');
  });

  it('badges never wrap their label word-per-line', () => {
    const { container } = render(<Badge tone="green">متاح الآن</Badge>);
    expect(container.querySelector('span')?.className).toContain('whitespace-nowrap');
  });
});
