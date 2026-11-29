import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/app/App';

describe('Fluxo completo da interface mobile-first', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('exibe modo padrão passar o celular, mostra descrição completa das cartas e roda turno por jogador sem fechar os olhos', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Modo padrão na tela inicial deve ser Passar o Celular (Olhos Abertos)
    expect(screen.getByTestId('active-mode-banner')).toHaveTextContent(
      /Passar o Celular \(Olhos Abertos\)/i,
    );

    // Na aba Papéis, nenhum resumo pode usar truncamento com line-clamp ou truncate
    await user.click(screen.getByRole('button', { name: /Papéis \(10\)/i }));
    const summaries = screen.getAllByTestId(/^role-summary-/);
    expect(summaries.length).toBe(18);
    for (const summary of summaries) {
      expect(summary.className).not.toContain('line-clamp-');
      expect(summary.className).not.toContain('truncate');
    }

    // Inicia partida no modo padrão Passar o Celular
    await user.click(screen.getByTestId('start-match-btn'));
    expect(screen.getByText(/Distribuição Secreta/i)).toBeInTheDocument();

    // Revela as 10 cartas
    for (let i = 0; i < 10; i++) {
      await user.click(screen.getByTestId('confirm-reveal-next-btn'));
    }

    expect(screen.getByText(/Noite 1 na Vila/i)).toBeInTheDocument();
    await user.click(screen.getByTestId('begin-night-steps-btn'));

    // Percorre todos os 10 turnos em ordem na roda até o amanhecer
    let guard = 0;
    while (screen.queryByText('Amanhecer na Vila') === null && guard < 15) {
      guard++;
      await user.click(screen.getByTestId('unlock-pass-turn-btn'));

      const actionKind = screen.getByTestId('pass-turn-action-kind').getAttribute('data-action');
      if (
        actionKind === 'lobisomem' ||
        actionKind === 'guardiao' ||
        actionKind === 'lider_culto'
      ) {
        const targets = screen.getAllByTestId(/^night-target-/);
        await user.click(targets[0]!);
      } else if (actionKind === 'vidente') {
        const targets = screen.getAllByTestId(/^night-target-/);
        await user.click(targets[1]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
      }

      await user.click(screen.getByTestId('confirm-pass-turn-btn'));
    }

    expect(screen.getByText('Amanhecer na Vila')).toBeInTheDocument();
    await user.click(screen.getByTestId('open-debate-btn'));
    await user.click(screen.getByTestId('go-to-vote-btn'));
    await user.click(screen.getByTestId('skip-vote-btn'));
    expect(screen.getByText(/Noite 2 na Vila/i)).toBeInTheDocument();
  });

  it('inicia com 10 jogadores, permite trocar avatar e preset e joga uma noite e dia no modo moderador', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Deve começar com 10 jogadores padrão e 10 cartas no preset Clássico 10
    expect(screen.getByText(/10 jogadores\s*[•·]\s*10 cartas/)).toBeInTheDocument();

    // Abre picker de avatar do 1º jogador e troca emoji
    await user.click(screen.getByRole('button', { name: /Alterar avatar de Ana/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '🦊' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Vai para aba de Papéis e escolhe Intrigas & Blefe (10)
    await user.click(screen.getByRole('button', { name: /Papéis \(10\)/i }));
    await user.click(screen.getByRole('button', { name: /Intrigas & Blefe/i }));
    expect(screen.getByTestId('role-count-bobo_da_corte')).toHaveTextContent('1');

    // Volta para Clássico 10 para noite sem Cupido longo
    await user.click(screen.getByRole('button', { name: /Clássico 10 Jogadores/i }));

    // Vai para Voz & Mesa e ativa Modo Moderador
    await user.click(screen.getByRole('button', { name: /Voz & Mesa/i }));
    await user.click(screen.getByRole('button', { name: /Modo Moderador/i }));

    // Inicia partida
    await user.click(screen.getByTestId('start-match-btn'));
    expect(screen.getByText(/Distribuição Secreta/i)).toBeInTheDocument();

    // Pula direto para Noite 1 como moderador
    await user.click(screen.getByRole('button', { name: /Ir direto p\/ Noite 1/i }));
    expect(screen.getByText('A Vila Dorme')).toBeInTheDocument();
    await user.click(screen.getByTestId('begin-night-steps-btn'));

    // Percorre todos os passos noturnos até o amanhecer
    let safetyCounter = 0;
    while (screen.queryByText('Amanhecer na Vila') === null && safetyCounter < 10) {
      safetyCounter++;
      const stepTitle = screen.getByTestId('night-step-title').textContent ?? '';
      if (stepTitle.includes('Guardião') || stepTitle.includes('Alcateia')) {
        const targets = screen.getAllByTestId(/night-target-/);
        await user.click(targets[0]!);
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle.includes('Bruxa')) {
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle.includes('Vidente')) {
        const targets = screen.getAllByTestId(/night-target-/);
        await user.click(targets[1]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else {
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      }
    }

    expect(screen.getByText('Amanhecer na Vila')).toBeInTheDocument();
    await user.click(screen.getByTestId('open-debate-btn'));
    expect(screen.getByTestId('debate-timer')).toBeInTheDocument();
    await user.click(screen.getByTestId('go-to-vote-btn'));
    await user.click(screen.getByTestId('skip-vote-btn'));
    expect(screen.getByText('A Vila Dorme')).toBeInTheDocument();
  });
});
