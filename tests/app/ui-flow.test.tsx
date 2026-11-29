import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/app/App';

describe('Fluxo completo da interface mobile-first', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('exibe modo padrão passar o celular, une revelação à 1ª noite e mantém votado secreto por padrão', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Modo padrão na tela inicial deve ser Passar o Celular (Olhos Abertos)
    expect(screen.getByTestId('active-mode-banner')).toHaveTextContent(
      /Passar o Celular \(Olhos Abertos\)/i,
    );

    // Na aba Papéis, nenhum resumo pode usar truncamento com line-clamp ou truncate
    await user.click(screen.getByRole('button', { name: /Papéis \(10\)/i }));
    const summaries = screen.getAllByTestId(/^role-summary-/);
    expect(summaries.length).toBe(19);
    for (const summary of summaries) {
      expect(summary.className).not.toContain('line-clamp-');
      expect(summary.className).not.toContain('truncate');
    }

    // Na aba Voz & Mesa, verifica opções ocultas por padrão, barra fixa inferior, feedback ao testar e cabeçalho fixo do som ambiente
    expect(screen.getByTestId('bottom-action-bar')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Voz & Mesa/i }));
    expect(screen.getByTestId('toggle-reveal-voted-role')).not.toBeChecked();
    expect(screen.getByTestId('toggle-reveal-dead-role')).not.toBeChecked();
    expect(screen.getByTestId('ambience-volume-value').className).toContain('tabular-nums');

    await user.click(screen.getByRole('button', { name: 'Só Texto' }));
    await user.click(screen.getByTestId('test-narrator-btn'));
    expect(screen.getByTestId('voice-test-feedback')).toHaveTextContent(/Só Texto/i);

    // Inicia partida no modo padrão Passar o Celular: pula revelação separada e cai direto na Noite 1
    await user.click(screen.getByTestId('start-match-btn'));
    expect(screen.queryByText(/Distribuição Secreta/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Noite 1 na Vila/i)).toBeInTheDocument();
    expect(screen.getByTestId('bottom-action-bar')).toBeInTheDocument();
    await user.click(screen.getByTestId('begin-night-steps-btn'));

    // Percorre todos os 10 turnos em ordem: cada jogador vê a carta completa E age na mesma tela
    let guard = 0;
    while (screen.queryByText('Amanhecer na Vila') === null && guard < 15) {
      guard++;
      await user.click(screen.getByTestId('unlock-pass-turn-btn'));
      expect(screen.getByTestId('first-night-role-card')).toBeInTheDocument();
      expect(screen.getByTestId('bottom-action-bar')).toBeInTheDocument();

      const actionKind = screen.getByTestId('pass-turn-action-kind').getAttribute('data-action');
      if (
        actionKind === 'lobisomem' ||
        actionKind === 'guardiao' ||
        actionKind === 'lider_culto'
      ) {
        const targets = screen.getAllByTestId(/^night-target-/);
        await user.click(targets[0]!);
      } else if (actionKind === 'vidente' || actionKind === 'vidente_aura') {
        const targets = screen.getAllByTestId(/^night-target-/);
        await user.click(targets[1]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
      }

      await user.click(screen.getByTestId('confirm-pass-turn-btn'));
    }

    expect(screen.getByText('Amanhecer na Vila')).toBeInTheDocument();
    expect(screen.queryByTestId('dawn-reveal-rule-badge')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId(/^dead-player-role-/)).toEqual([]);
    expect(screen.getByTestId('bottom-action-bar')).toBeInTheDocument();
    const dawnCaption = screen.getByTestId('narrator-caption');
    expect(dawnCaption.className).not.toContain('line-clamp-');
    expect(dawnCaption.className).not.toContain('truncate');
    expect(dawnCaption).not.toHaveTextContent(/segredo/i);

    await user.click(screen.getByTestId('open-debate-btn'));
    expect(screen.getByTestId('bottom-action-bar')).toBeInTheDocument();
    const debateCaption = screen.getByTestId('narrator-caption');
    expect(debateCaption.className).not.toContain('line-clamp-');
    expect(debateCaption.className).not.toContain('truncate');
    await user.click(screen.getByTestId('go-to-vote-btn'));
    expect(screen.getByTestId('bottom-action-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('vote-reveal-rule-badge')).not.toBeInTheDocument();

    const candidates = screen.getAllByTestId(/^vote-candidate-/);
    await user.click(candidates[0]!);
    await user.click(screen.getByTestId('confirm-vote-eliminate-btn'));
    expect(screen.getByTestId('narrator-caption')).not.toHaveTextContent(/segredo|papel revelado/i);

    if (screen.queryByText('Último Tiro do Caçador')) {
      const hunterTargets = screen.getAllByTestId(/^hunter-target-/);
      await user.click(hunterTargets[0]!);
      await user.click(screen.getByTestId('confirm-hunter-shot-btn'));
    }

    expect(screen.getByText(/Noite 2 na Vila/i)).toBeInTheDocument();
    expect(screen.getByTestId('voted-summary-badge')).not.toHaveTextContent(/segredo/i);
  });

  it('permite habilitar a opção para revelar o papel de quem for eliminado no voto', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Voz & Mesa/i }));
    const toggle = screen.getByTestId('toggle-reveal-voted-role');
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(toggle).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Modo Moderador/i }));
    await user.click(screen.getByTestId('start-match-btn'));
    await user.click(screen.getByRole('button', { name: /Ir direto p\/ Noite 1/i }));
    await user.click(screen.getByTestId('begin-night-steps-btn'));

    let guard = 0;
    while (screen.queryByText('Amanhecer na Vila') === null && guard < 10) {
      guard++;
      const stepTitle = screen.getByTestId('night-step-title').textContent ?? '';
      if (stepTitle.includes('Guardião') || stepTitle.includes('Alcateia')) {
        await user.click(screen.getAllByTestId(/night-target-/)[0]!);
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle.includes('Vidente')) {
        await user.click(screen.getAllByTestId(/night-target-/)[1]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else {
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      }
    }

    await user.click(screen.getByTestId('open-debate-btn'));
    await user.click(screen.getByTestId('go-to-vote-btn'));
    expect(screen.getByTestId('vote-reveal-rule-badge')).toHaveTextContent(/será revelado/i);

    await user.click(screen.getAllByTestId(/^vote-candidate-/)[0]!);
    await user.click(screen.getByTestId('confirm-vote-eliminate-btn'));
    expect(screen.getByTestId('narrator-caption')).toHaveTextContent(/Seu papel revelado é/i);

    if (screen.queryByText('Último Tiro do Caçador')) {
      await user.click(screen.getAllByTestId(/^hunter-target-/)[0]!);
      await user.click(screen.getByTestId('confirm-hunter-shot-btn'));
    }

    expect(screen.getByText('A Vila Dorme')).toBeInTheDocument();
    expect(screen.getByTestId('voted-summary-badge')).not.toHaveTextContent(/segredo/i);
    expect(screen.getByTestId('voted-summary-badge')).toHaveTextContent(/\(/);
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

  it('permite reordenar jogadores por teclado/alça na tela inicial e entre rodadas', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Na tela inicial, move Ana (1ª) uma posição para baixo (Bruno vira 1º)
    const anaHandle = screen.getByTestId('setup-drag-handle-player-default-1');
    anaHandle.focus();
    await user.keyboard('{ArrowDown}');

    expect(within(screen.getByTestId('player-row-0')).getByDisplayValue('Bruno')).toBeInTheDocument();
    expect(within(screen.getByTestId('player-row-1')).getByDisplayValue('Ana')).toBeInTheDocument();

    // Inicia partida no modo padrão Passar o Celular: preview da Noite 1 começa por Bruno
    await user.click(screen.getByTestId('start-match-btn'));
    expect(screen.getByTestId('night-order-preview')).toHaveTextContent(/1\. Bruno.*2\. Ana/);

    // Abre modal de reordenação antes da Noite 1 e move Carla (3ª) para 1ª posição
    await user.click(screen.getByTestId('open-reorder-players-btn'));
    expect(screen.getByTestId('reorder-players-modal')).toBeInTheDocument();
    const carlaModalHandle = screen.getByTestId('modal-drag-handle-player-default-3');
    carlaModalHandle.focus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    await user.click(screen.getByTestId('close-reorder-modal-btn'));

    expect(screen.getByTestId('night-order-preview')).toHaveTextContent(/1\. Carla/);

    // Ao iniciar a Noite 1, o 1º turno chama exatamente Carla
    await user.click(screen.getByTestId('begin-night-steps-btn'));
    expect(screen.getByTestId('pass-turn-player-name')).toHaveTextContent('Carla');
  });

  async function runModeratorNightWithGuaranteedKill(
    user: ReturnType<typeof userEvent.setup>,
    revealDeadRole: boolean,
  ) {
    const view = render(<App />);
    await user.click(screen.getByRole('button', { name: /Voz & Mesa/i }));
    const deadToggle = screen.getByTestId('toggle-reveal-dead-role');
    expect(deadToggle).not.toBeChecked();
    if (revealDeadRole) {
      await user.click(deadToggle);
      expect(deadToggle).toBeChecked();
    }

    await user.click(screen.getByRole('button', { name: 'Só Texto' }));
    await user.click(screen.getByRole('button', { name: /Modo Moderador/i }));
    await user.click(screen.getByTestId('start-match-btn'));
    await user.click(screen.getByRole('button', { name: /Ir direto p\/ Noite 1/i }));
    await user.click(screen.getByTestId('begin-night-steps-btn'));

    let guardedTestId: string | null = null;
    let guard = 0;
    while (screen.queryByText('Amanhecer na Vila') === null && guard < 12) {
      guard++;
      if (screen.queryByText('Último Tiro do Caçador')) {
        await user.click(screen.getAllByTestId(/^hunter-target-/)[0]!);
        await user.click(screen.getByTestId('confirm-hunter-shot-btn'));
        continue;
      }

      const stepTitle = screen.getByTestId('night-step-title').textContent ?? '';
      if (stepTitle.includes('Guardião')) {
        const firstTarget = screen.getAllByTestId(/^night-target-/)[0]!;
        guardedTestId = firstTarget.getAttribute('data-testid');
        await user.click(firstTarget);
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle.includes('Alcateia')) {
        const targets = screen.getAllByTestId(/^night-target-/);
        const unguarded =
          targets.find((el) => el.getAttribute('data-testid') !== guardedTestId) ?? targets[0]!;
        await user.click(unguarded);
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle.includes('Vidente')) {
        await user.click(screen.getAllByTestId(/^night-target-/)[0]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else {
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      }
    }

    expect(screen.getByText('Amanhecer na Vila')).toBeInTheDocument();
    return view;
  }

  it('mantém papel de quem morreu oculto por padrão no amanhecer e revela quando habilitado', async () => {
    const user1 = userEvent.setup();
    const firstView = await runModeratorNightWithGuaranteedKill(user1, false);
    expect(screen.queryByTestId('dawn-reveal-rule-badge')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId(/^dead-player-role-/)).toEqual([]);
    expect(screen.getByTestId('narrator-caption')).not.toHaveTextContent(
      /segredo|Seu papel revelado é/i,
    );

    firstView.unmount();
    window.localStorage.clear();

    const user2 = userEvent.setup();
    await runModeratorNightWithGuaranteedKill(user2, true);
    expect(screen.getByTestId('dawn-reveal-rule-badge')).toHaveTextContent(/será revelado/i);
    const revealedBadges = screen.getAllByTestId(/^dead-player-role-/);
    expect(revealedBadges.length).toBeGreaterThanOrEqual(1);
    for (const badge of revealedBadges) {
      expect(badge).not.toHaveTextContent(/segredo/i);
    }
    expect(screen.getByTestId('narrator-caption')).toHaveTextContent(/Seu papel revelado é|\(/i);
  });

  it('aciona despertador ao zerar debate, diferencia Vidente de Vidente de Aura e abre catálogo compartilhável', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/');
    const view = render(<App />);

    // Abre catálogo geral e inspeciona Vidente de Aura
    await user.click(screen.getByTestId('open-catalog-btn'));
    expect(screen.getByTestId('role-catalog-view')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^catalog-role-card-/).length).toBe(19);
    await user.click(screen.getByTestId('catalog-role-card-vidente_aura'));
    expect(screen.getByTestId('catalog-role-detail')).toBeInTheDocument();
    await user.click(screen.getByTestId('catalog-play-spotlight-btn'));
    expect(screen.getByTestId('role-spotlight-overlay')).toBeInTheDocument();
    await user.click(screen.getByTestId('close-role-detail-btn'));
    await user.click(screen.getByTestId('close-catalog-btn'));

    // Inclui Vidente de Aura substituindo 1 Aldeão no preset e compartilha o link do set
    await user.click(screen.getByRole('button', { name: /Papéis \(10\)/i }));
    await user.click(screen.getByRole('button', { name: 'Diminuir Aldeão' }));
    await user.click(screen.getByRole('button', { name: 'Aumentar Vidente de Aura' }));
    await user.click(screen.getByTestId('setup-share-deck-catalog-btn'));
    const urlInput = screen.getByTestId('catalog-share-url-input') as HTMLInputElement;
    expect(urlInput.value).toContain('catalogo=partida');
    expect(urlInput.value).toContain('vidente_aura%3A1');
    await user.click(screen.getByTestId('close-catalog-btn'));

    // Confirma as 5 opções de voz neural, seleciona Só Texto e Modo Moderador
    await user.click(screen.getByRole('button', { name: /Voz & Mesa/i }));
    expect(screen.getByTestId('piper-voice-pt_BR-cadu-medium')).toBeInTheDocument();
    expect(screen.getByTestId('piper-voice-pt_BR-jeff-medium')).toBeInTheDocument();
    expect(screen.getByTestId('piper-voice-pt_PT-tugão-medium')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Só Texto' }));
    await user.click(screen.getByRole('button', { name: /Modo Moderador/i }));

    await user.click(screen.getByTestId('start-match-btn'));
    await user.click(screen.getByRole('button', { name: /Ir direto p\/ Noite 1/i }));
    await user.click(screen.getByTestId('begin-night-steps-btn'));

    let sawExactSeer = false;
    let sawAuraSeer = false;
    let guard = 0;
    while (screen.queryByText('Amanhecer na Vila') === null && guard < 12) {
      guard++;
      if (screen.queryByText('Último Tiro do Caçador')) {
        await user.click(screen.getAllByTestId(/^hunter-target-/)[0]!);
        await user.click(screen.getByTestId('confirm-hunter-shot-btn'));
        continue;
      }

      const stepTitle = screen.getByTestId('night-step-title').textContent ?? '';
      if (stepTitle === 'Vidente') {
        await user.click(screen.getAllByTestId(/^night-target-/)[0]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
        const visionText = screen.getByTestId('seer-vision-role').textContent ?? '';
        expect(visionText).not.toContain('Inocente à visão');
        sawExactSeer = true;
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle === 'Vidente de Aura') {
        await user.click(screen.getAllByTestId(/^night-target-/)[0]!);
        await user.click(screen.getByTestId('seer-reveal-btn'));
        const auraText = screen.getByTestId('seer-vision-role').textContent ?? '';
        expect(auraText).toMatch(/Lobisomem \(Alcateia\)|Inocente à visão/);
        sawAuraSeer = true;
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else if (stepTitle.includes('Guardião') || stepTitle.includes('Alcateia')) {
        await user.click(screen.getAllByTestId(/^night-target-/)[0]!);
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      } else {
        await user.click(screen.getByTestId('confirm-night-step-btn'));
      }
    }

    expect(sawExactSeer).toBe(true);
    expect(sawAuraSeer).toBe(true);

    // Abre catálogo dentro da partida mostrando apenas os papéis em jogo
    await user.click(screen.getByTestId('in-game-catalog-btn'));
    expect(screen.getByTestId('catalog-role-card-vidente_aura')).toBeInTheDocument();
    expect(screen.queryByTestId('catalog-role-card-lider_culto')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('catalog-scope-all'));
    expect(screen.getByTestId('catalog-role-card-lider_culto')).toBeInTheDocument();
    await user.click(screen.getByTestId('close-catalog-btn'));

    // Debate -> reduz timer até 00:00 e verifica despertador
    await user.click(screen.getByTestId('open-debate-btn'));
    for (let i = 0; i < 10; i++) {
      if (screen.getByTestId('debate-timer').textContent === '00:00') break;
      await user.click(screen.getByTestId('debate-minus-30s-btn'));
    }
    expect(screen.getByTestId('debate-timer')).toHaveTextContent('00:00');
    expect(screen.getByTestId('debate-alarm-banner')).toBeInTheDocument();
    expect(screen.getByTestId('narrator-caption')).toHaveTextContent(/Tempo esgotado/i);
    await user.click(screen.getByTestId('dismiss-debate-alarm-btn'));
    expect(screen.queryByTestId('dismiss-debate-alarm-btn')).not.toBeInTheDocument();

    // Testa abertura direta do catálogo compartilhado via URL (modo standalone)
    view.unmount();
    window.history.replaceState(
      {},
      '',
      '/?catalogo=partida&papeis=lobisomem:2,vidente_aura:1,bruxa:1',
    );
    render(<App />);
    expect(screen.getByTestId('role-catalog-view')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^catalog-role-card-/).length).toBe(3);
    await user.click(screen.getByTestId('catalog-go-to-game-btn'));
    expect(screen.getByTestId('start-match-btn')).toBeInTheDocument();
  });
});
