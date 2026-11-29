import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ROLE_IDS } from '../../src/domain/impl/roles';
import { ROLE_ART_DATA } from '../../src/app/assets/roleArtData';
import { AnimatedRoleArt } from '../../src/app/components/AnimatedRoleArt';

describe('Artes vetorizadas e animações exclusivas dos 19 personagens', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('possui vetorização válida para todos os 19 papéis', () => {
    expect(Object.keys(ROLE_ART_DATA).sort()).toEqual([...ROLE_IDS].sort());

    for (const roleId of ROLE_IDS) {
      const entry = ROLE_ART_DATA[roleId];
      expect(entry.viewBox).toBe('0 0 512 512');
      expect(entry.paths.length).toBeGreaterThan(0);
      for (const pathData of entry.paths) {
        expect(pathData.length).toBeGreaterThan(100);
      }
    }
  });

  it('renderiza arte vetorizada, contorno animado e classe exclusiva para cada personagem com replay ao toque', async () => {
    const user = userEvent.setup();

    for (const roleId of ROLE_IDS) {
      const { container, unmount } = render(<AnimatedRoleArt roleId={roleId} />);
      const button = screen.getByTestId('role-animated-art');
      expect(button).toHaveAttribute('data-role-art', roleId);
      expect(container.querySelector('svg')).not.toBeNull();
      expect(container.querySelector('.role-art-stroke')).not.toBeNull();
      expect(container.querySelector('.role-art-fill')).not.toBeNull();
      expect(container.querySelector(`.role-anim-${roleId}`)).not.toBeNull();

      if (roleId === 'lobisomem') {
        const beforeWrapper = container.querySelector(`.role-anim-${roleId}`);
        await user.click(button);
        const afterWrapper = container.querySelector(`.role-anim-${roleId}`);
        expect(afterWrapper).not.toBeNull();
        expect(afterWrapper).not.toBe(beforeWrapper);
      }

      unmount();
    }
  });

  it('abre destaque em tela cheia e faz pouso suave até a carta final', () => {
    vi.useFakeTimers();
    const { unmount } = render(<AnimatedRoleArt roleId="vidente" />);

    const overlay = screen.getByTestId('role-spotlight-overlay');
    expect(overlay).toHaveAttribute('data-spotlight-phase', 'spotlight');
    expect(screen.getByTestId('role-spotlight-art')).toBeInTheDocument();
    expect(screen.getByText('Vidente')).toBeInTheDocument();

    fireEvent.click(overlay);
    const dockingOverlay = screen.getByTestId('role-spotlight-overlay');
    expect(dockingOverlay).toHaveAttribute('data-spotlight-phase', 'docking');
    expect(dockingOverlay.style.position).toBe('absolute');
    expect(screen.getByTestId('role-spotlight-art').className).toContain('role-art-settled');

    act(() => {
      vi.advanceTimersByTime(750);
    });

    expect(screen.queryByTestId('role-spotlight-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('role-animated-art').className).toContain('role-art-settled');

    unmount();
  });

  it('pula o overlay em tela cheia quando prefers-reduced-motion está ativo', () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const { unmount } = render(<AnimatedRoleArt roleId="lobisomem" />);
      expect(screen.queryByTestId('role-spotlight-overlay')).not.toBeInTheDocument();
      expect(screen.getByTestId('role-animated-art').className).not.toContain('opacity-0');
      unmount();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it('renderiza diretamente encaixado quando autoSpotlight é falso e suporta modo não interativo', () => {
    const { container, unmount } = render(
      <AnimatedRoleArt roleId="vidente_aura" size="sm" autoSpotlight={false} interactive={false} />,
    );
    expect(screen.queryByTestId('role-spotlight-overlay')).not.toBeInTheDocument();
    expect(container.querySelector('button')).toBeNull();
    expect(screen.getByTestId('role-animated-art')).toHaveAttribute('data-role-art', 'vidente_aura');
    unmount();
  });
});
