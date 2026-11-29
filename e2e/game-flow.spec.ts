import { expect, test, type Page } from '@playwright/test';

async function expectFixedBottomButton(page: Page, btnTestId: string) {
  const bar = page.getByTestId('bottom-action-bar');
  await expect(bar).toBeVisible();
  const barPosition = await bar.evaluate((el) => window.getComputedStyle(el).position);
  expect(barPosition).toBe('fixed');

  const btnBox = await page.getByTestId(btnTestId).boundingBox();
  const vp = page.viewportSize();
  expect(btnBox).not.toBeNull();
  if (btnBox && vp) {
    expect(btnBox.y).toBeGreaterThanOrEqual(0);
    expect(btnBox.y + btnBox.height).toBeLessThanOrEqual(vp.height + 1);
  }
}

async function runModeratorNightUntilDawnWithKill(page: Page) {
  let guardianTargetTestId: string | null = null;
  for (let guard = 0; guard < 12; guard++) {
    if (await page.getByRole('heading', { name: 'Amanhecer na Vila' }).isVisible()) break;
    if (await page.getByText('Último Tiro do Caçador').isVisible()) {
      await page.locator('[data-testid^="hunter-target-"]').first().click();
      await page.getByTestId('confirm-hunter-shot-btn').click();
      continue;
    }

    const title = (await page.getByTestId('night-step-title').textContent()) ?? '';
    if (title.includes('Guardião')) {
      const firstTarget = page.locator('[data-testid^="night-target-"]').first();
      guardianTargetTestId = await firstTarget.getAttribute('data-testid');
      await firstTarget.click();
      await page.getByTestId('confirm-night-step-btn').click();
    } else if (title.includes('Alcateia')) {
      const targets = page.locator('[data-testid^="night-target-"]');
      const count = await targets.count();
      let chosenIdx = 0;
      for (let i = 0; i < count; i++) {
        const id = await targets.nth(i).getAttribute('data-testid');
        if (id && id !== guardianTargetTestId) {
          chosenIdx = i;
          break;
        }
      }
      await targets.nth(chosenIdx).click();
      await page.getByTestId('confirm-night-step-btn').click();
    } else if (title.includes('Vidente')) {
      await page.locator('[data-testid^="night-target-"]').nth(1).click();
      await page.getByTestId('seer-reveal-btn').click();
      await page.getByTestId('confirm-night-step-btn').click();
    } else {
      await page.getByTestId('confirm-night-step-btn').click();
    }
  }
}

// PNG 1x1 válido em base64 para simular envio de foto da câmera/galeria
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADklEQVR4nGNg+M9AAAoAAXUB/0e5/u8AAAAASUVORK5CYII=',
  'base64',
);

test.describe('Lobisomem da Vila — Fluxo completo E2E', () => {
  test('monta roda de 10 amigos, salva foto persistente e joga rodada completa sem erros', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith('http://127.0.0.1')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Lobisomem da Vila' })).toBeVisible();

    // Garante ausência de scroll horizontal e botão Adicionar dentro da viewport no mobile
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    const addBtnBox = await page.getByRole('button', { name: 'Adicionar' }).boundingBox();
    const viewport = page.viewportSize();
    expect(addBtnBox).not.toBeNull();
    if (addBtnBox && viewport) {
      expect(addBtnBox.x + addBtnBox.width).toBeLessThanOrEqual(viewport.width);
    }

    // Abre catálogo completo de personagens e fecha
    await page.getByTestId('open-catalog-btn').click();
    await expect(page.getByRole('heading', { name: 'Catálogo de Papéis' })).toBeVisible();
    await expect(page.getByTestId('catalog-role-card-lobisomem_alfa')).toBeVisible();
    await expect(page.getByTestId('catalog-role-card-vidente_aura')).toBeVisible();
    await expect(page.getByTestId('catalog-role-card-bobo_da_corte')).toBeVisible();
    await page.getByTestId('close-catalog-btn').click();

    // Envia uma foto para o avatar da Ana e garante salvamento
    await page.getByRole('button', { name: 'Alterar avatar de Ana' }).click();
    await page.getByRole('button', { name: 'Câmera' }).click();
    await page.getByTestId('avatar-file-input').setInputFiles({
      name: 'ana-selfie.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByRole('dialog')).toBeHidden();

    // Recarrega e verifica que a foto salva de jogo anterior está disponível no modal
    await page.reload();
    await page.getByRole('button', { name: 'Alterar avatar de Bruno' }).click();
    await page.getByRole('button', { name: /Salvas \(1\)/i }).click();
    await expect(page.getByRole('img', { name: 'Ana' })).toBeVisible();
    await page.getByRole('button', { name: 'Fechar modal de avatar' }).click();

    // Confere os 3 sets de 10 jogadores e garante ausência de truncamento nas descrições dos personagens
    await page.getByRole('button', { name: /Papéis \(10\)/i }).click();
    const roleCardsAudit = await page.evaluate(() => {
      const summaries = Array.from(document.querySelectorAll('[data-testid^="role-summary-"]'));
      return summaries.map((el) => {
        const style = window.getComputedStyle(el);
        return {
          id: el.getAttribute('data-testid'),
          webkitLineClamp: style.webkitLineClamp,
          clipped: el.scrollHeight > el.clientHeight + 2 || style.textOverflow === 'ellipsis',
        };
      });
    });
    expect(roleCardsAudit.length).toBe(19);
    for (const card of roleCardsAudit) {
      expect(card.webkitLineClamp).not.toBe('2');
      expect(card.clipped).toBe(false);
    }

    const rolesOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(rolesOverflow).toBe(false);

    await page.getByRole('button', { name: /Intrigas & Blefe/i }).click();
    await expect(page.getByTestId('role-count-bobo_da_corte')).toHaveText('1');
    await page.getByRole('button', { name: /Lua de Sangue/i }).click();
    await expect(page.getByTestId('role-count-lobisomem_alfa')).toHaveText('1');
    await page.getByRole('button', { name: /Clássico 10 Jogadores/i }).click();

    // Configura Voz & Mesa: valida feedback ao testar sem voz, altura fixa do slider e ativa Só Texto + Modo Moderador
    await page.getByRole('button', { name: /Voz & Mesa/i }).click();
    const sliderHeader = page.getByTestId('ambience-slider-header');
    const slider = page.getByTestId('ambience-volume-slider');
    const sliderHeights: number[] = [];
    for (const val of ['0', '1', '11', '25', '88', '100']) {
      await slider.fill(val);
      await expect(page.getByTestId('ambience-volume-value')).toHaveText(`${val}%`);
      const box = await sliderHeader.boundingBox();
      expect(box).not.toBeNull();
      if (box) sliderHeights.push(Math.round(box.height));
    }
    expect(new Set(sliderHeights).size).toBe(1);

    // Valida 5 opções de voz neural em Voz & Mesa
    await expect(page.getByTestId('piper-voice-pt_BR-faber-medium')).toBeVisible();
    await expect(page.getByTestId('piper-voice-pt_BR-cadu-medium')).toBeVisible();
    await expect(page.getByTestId('piper-voice-pt_BR-jeff-medium')).toBeVisible();
    await expect(page.getByTestId('piper-voice-pt_BR-edresson-low')).toBeVisible();
    await expect(page.getByTestId('piper-voice-pt_PT-tugão-medium')).toBeVisible();

    await page.getByRole('button', { name: 'Só Texto' }).click();
    await page.getByTestId('test-narrator-btn').click();
    await expect(page.getByTestId('voice-test-feedback')).toContainText(/Só Texto/i);
    await expect(page.getByTestId('toggle-reveal-dead-role')).not.toBeChecked();
    await page.getByRole('button', { name: /Modo Moderador/i }).click();

    // Inicia partida
    await page.getByTestId('start-match-btn').click();
    await expect(page.getByText('Distribuição Secreta')).toBeVisible();
    await page.getByRole('button', { name: 'Ir direto p/ Noite 1' }).click();

    // Noite 1
    await expect(page.getByText('A Vila Dorme')).toBeVisible();
    await expect(page.getByTestId('narrator-caption')).toContainText('primeira noite');
    await page.getByTestId('begin-night-steps-btn').click();

    await runModeratorNightUntilDawnWithKill(page);

    await expect(page.getByText('Amanhecer na Vila')).toBeVisible();
    await expect(page.getByTestId('dawn-reveal-rule-badge')).toHaveCount(0);
    await expect(page.locator('[data-testid^="dead-player-role-"]')).toHaveCount(0);
    await page.getByTestId('open-debate-btn').click();
    await expect(page.getByTestId('debate-timer')).toBeVisible();

    for (let i = 0; i < 12; i++) {
      if ((await page.getByTestId('debate-timer').textContent()) === '00:00') break;
      await page.getByTestId('debate-minus-30s-btn').click();
    }
    await expect(page.getByTestId('debate-alarm-banner')).toBeVisible();
    await page.getByTestId('dismiss-debate-alarm-btn').click();

    await page.getByTestId('go-to-vote-btn').click();
    await page.locator('[data-testid^="vote-candidate-"]').first().click();
    await page.getByTestId('confirm-vote-eliminate-btn').click();

    if (await page.getByText('Último Tiro do Caçador').isVisible()) {
      await page.locator('[data-testid^="hunter-target-"]').first().click();
      await page.getByTestId('confirm-hunter-shot-btn').click();
    }

    await expect(page.getByText('A Vila Dorme')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('modo padrão Passar o Celular (Olhos Abertos) une revelação à 1ª noite e oculta função do votado por padrão', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith('http://127.0.0.1')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/');
    await expect(page.getByTestId('active-mode-banner')).toContainText(
      'Passar o Celular (Olhos Abertos)',
    );

    // Reordena Ana para baixo de Bruno arrastando a alça na tela inicial
    const anaHandle = page.getByTestId('setup-drag-handle-player-default-1');
    const brunoRow = page.getByTestId('player-row-1');
    await anaHandle.scrollIntoViewIfNeeded();
    const anaHandleBox = await anaHandle.boundingBox();
    const brunoRowBox = await brunoRow.boundingBox();
    expect(anaHandleBox).not.toBeNull();
    expect(brunoRowBox).not.toBeNull();
    if (anaHandleBox && brunoRowBox) {
      const startX = anaHandleBox.x + anaHandleBox.width / 2;
      const startY = anaHandleBox.y + anaHandleBox.height / 2;
      const targetY = brunoRowBox.y + brunoRowBox.height * 0.8;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX, targetY, { steps: 14 });
      await page.mouse.up();
    }
    await expect(page.getByTestId('player-row-0').locator('input')).toHaveValue('Bruno');
    await expect(page.getByTestId('player-row-1').locator('input')).toHaveValue('Ana');

    const setupReorderOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(setupReorderOverflow).toBe(false);

    // Ativa Só Texto e verifica que revelar papel do votado começa desmarcado
    await page.getByRole('button', { name: /Voz & Mesa/i }).click();
    await page.getByRole('button', { name: 'Só Texto' }).click();
    await expect(page.getByTestId('mode-passar-celular-btn')).toContainText('Padrão');
    await expect(page.getByTestId('toggle-reveal-voted-role')).not.toBeChecked();
    await expect(page.getByTestId('toggle-reveal-dead-role')).not.toBeChecked();

    // Ao iniciar partida, vai direto para a Noite 1 (sem etapa separada de só revelar cartas)
    await page.getByTestId('start-match-btn').click();
    await expect(page.getByText('Distribuição Secreta')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Noite 1 na Vila' })).toBeVisible();
    await expect(page.getByTestId('night-order-preview')).toContainText('1. Bruno');
    await expect(page.getByTestId('narrator-caption')).toContainText('Ninguém precisa fechar os olhos');

    // Reordena Bruno de volta para a 2ª posição pelo modal entre rodadas (Ana volta a 1ª)
    await page.getByTestId('open-reorder-players-btn').click();
    await expect(page.getByTestId('reorder-players-modal')).toBeVisible();
    const brunoModalHandle = page.getByTestId('modal-drag-handle-player-default-2');
    const modalRow1 = page.getByTestId('reorder-modal-row-1');
    const bmBox = await brunoModalHandle.boundingBox();
    const mr1Box = await modalRow1.boundingBox();
    expect(bmBox).not.toBeNull();
    expect(mr1Box).not.toBeNull();
    if (bmBox && mr1Box) {
      const mx = bmBox.x + bmBox.width / 2;
      const my = bmBox.y + bmBox.height / 2;
      await page.mouse.move(mx, my);
      await page.mouse.down();
      await page.mouse.move(mx, mr1Box.y + mr1Box.height * 0.8, { steps: 14 });
      await page.mouse.up();
    }
    await expect(page.getByTestId('reorder-modal-row-0')).toContainText('Ana');
    await page.getByTestId('close-reorder-modal-btn').click();
    await expect(page.getByTestId('night-order-preview')).toContainText('1. Ana');
    await expectFixedBottomButton(page, 'begin-night-steps-btn');

    await page.getByTestId('begin-night-steps-btn').click();

    const expectedOrder = [
      'Ana',
      'Bruno',
      'Carla',
      'Diego',
      'Elena',
      'Felipe',
      'Gabi',
      'Hugo',
      'Iara',
      'João',
    ];

    for (const [idx, expectedName] of expectedOrder.entries()) {
      await expect(page.getByTestId('pass-turn-player-name')).toHaveText(expectedName);
      await page.getByTestId('unlock-pass-turn-btn').click();
      await expect(page.getByTestId('first-night-role-card')).toBeVisible();

      const spotlightOverlay = page.getByTestId('role-spotlight-overlay');
      if (idx === 0) {
        await expect(spotlightOverlay).toBeVisible();
        const overlayBox = await spotlightOverlay.boundingBox();
        const stageArtBox = await page.getByTestId('role-spotlight-art').boundingBox();
        const vp = page.viewportSize();
        expect(overlayBox).not.toBeNull();
        expect(stageArtBox).not.toBeNull();
        if (overlayBox && vp) {
          expect(overlayBox.width).toBeGreaterThanOrEqual(vp.width - 2);
          expect(overlayBox.height).toBeGreaterThanOrEqual(vp.height - 2);
        }
        expect((stageArtBox?.width ?? 0) > 200).toBe(true);
        // Aguarda a transição suave automática de volta ao tamanho da carta
        await expect(spotlightOverlay).toBeHidden({ timeout: 5000 });
      } else if (await spotlightOverlay.isVisible()) {
        await spotlightOverlay.click();
        if (idx === 1) {
          await expect(spotlightOverlay).toHaveAttribute('data-spotlight-phase', 'docking');
          const dockingPosition = await spotlightOverlay.evaluate(
            (el) => window.getComputedStyle(el).position,
          );
          expect(dockingPosition).toBe('absolute');
        }
        await expect(spotlightOverlay).toBeHidden({ timeout: 3000 });
      }

      const artBtn = page.getByTestId('role-animated-art');
      await expect(artBtn).toBeVisible();
      const artSvg = artBtn.getByTestId('role-vector-svg');
      await expect(artSvg.locator('path').first()).toBeVisible();
      const artBox = await artSvg.boundingBox();
      expect(artBox).not.toBeNull();
      expect((artBox?.width ?? 0) > 40 && (artBox?.height ?? 0) > 40).toBe(true);

      const actionKind = await page
        .getByTestId('pass-turn-action-kind')
        .getAttribute('data-action');

      if (idx === 0) {
        await expectFixedBottomButton(
          page,
          actionKind === 'vidente' ? 'seer-reveal-btn' : 'confirm-pass-turn-btn',
        );
      }

      if (
        actionKind === 'lobisomem' ||
        actionKind === 'guardiao' ||
        actionKind === 'lider_culto'
      ) {
        await page.locator('[data-testid^="night-target-"]').first().click();
      } else if (actionKind === 'vidente') {
        await page.locator('[data-testid^="night-target-"]').nth(1).click();
        await page.getByTestId('seer-reveal-btn').click();
      }

      await page.getByTestId('confirm-pass-turn-btn').click();
    }

    await expect(page.getByRole('heading', { name: 'Amanhecer na Vila' })).toBeVisible();
    await expect(page.getByTestId('dawn-reveal-rule-badge')).toHaveCount(0);
    await expect(page.locator('[data-testid^="dead-player-role-"]')).toHaveCount(0);
    await expectFixedBottomButton(page, 'open-debate-btn');
    await expect(page.getByTestId('narrator-caption')).toContainText('turnos secretos');
    await expect(page.getByTestId('narrator-caption')).not.toContainText('abrir os olhos');

    const dawnCaptionAudit = await page.getByTestId('narrator-caption').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        webkitLineClamp: style.webkitLineClamp,
        textOverflow: style.textOverflow,
        clipped: el.scrollHeight > el.clientHeight + 2,
      };
    });
    expect(dawnCaptionAudit.webkitLineClamp).not.toBe('2');
    expect(dawnCaptionAudit.textOverflow).not.toBe('ellipsis');
    expect(dawnCaptionAudit.clipped).toBe(false);

    await page.getByTestId('open-debate-btn').click();
    await expectFixedBottomButton(page, 'go-to-vote-btn');
    const debateCaptionAudit = await page.getByTestId('narrator-caption').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        webkitLineClamp: style.webkitLineClamp,
        textOverflow: style.textOverflow,
        clipped: el.scrollHeight > el.clientHeight + 2,
      };
    });
    expect(debateCaptionAudit.webkitLineClamp).not.toBe('2');
    expect(debateCaptionAudit.textOverflow).not.toBe('ellipsis');
    expect(debateCaptionAudit.clipped).toBe(false);

    await page.getByTestId('go-to-vote-btn').click();
    await expectFixedBottomButton(page, 'confirm-vote-eliminate-btn');
    await expect(page.getByTestId('vote-reveal-rule-badge')).toHaveCount(0);

    await page.locator('[data-testid^="vote-candidate-"]').first().click();
    await page.getByTestId('confirm-vote-eliminate-btn').click();
    await expect(page.getByTestId('narrator-caption')).not.toContainText('segredo');
    await expect(page.getByTestId('narrator-caption')).not.toContainText('papel revelado');

    if (await page.getByText('Último Tiro do Caçador').isVisible()) {
      await page.locator('[data-testid^="hunter-target-"]').first().click();
      await page.getByTestId('confirm-hunter-shot-btn').click();
    }

    await expect(page.getByRole('heading', { name: 'Noite 2 na Vila' })).toBeVisible();
    await expect(page.getByTestId('voted-summary-badge')).not.toContainText('segredo');
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('exibe erro detalhado e atalho para IA Neural quando a Voz Nativa falha no teste', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      class FakeUtterance {
        text: string;
        lang = 'pt-BR';
        rate = 1;
        pitch = 1;
        volume = 1;
        voice: unknown = null;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((event: { error: string }) => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      }
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        configurable: true,
        writable: true,
        value: FakeUtterance,
      });
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        writable: true,
        value: {
          speaking: false,
          pending: false,
          paused: false,
          speak(u: FakeUtterance) {
            setTimeout(() => u.onerror?.({ error: 'not-allowed' }), 20);
          },
          cancel() {},
          resume() {},
          addEventListener() {},
          removeEventListener() {},
          getVoices: () => [{ name: 'Luciana', lang: 'pt-BR', localService: true, default: true }],
        },
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Voz & Mesa/i }).click();
    await page.getByRole('button', { name: 'Voz Nativa' }).click();
    await page.getByTestId('test-narrator-btn').click();

    const feedback = page.getByTestId('voice-test-feedback');
    await expect(feedback).toBeVisible();
    await expect(feedback).toContainText(/bloqueada|IA Neural/i);
    await expect(page.getByTestId('fallback-to-piper-btn')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('permite habilitar a opção para revelar o papel de quem morreu no amanhecer', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith('http://127.0.0.1')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Voz & Mesa/i }).click();
    const toggle = page.getByTestId('toggle-reveal-dead-role');
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await expect(toggle).toBeChecked();

    await page.getByRole('button', { name: 'Só Texto' }).click();
    await page.getByRole('button', { name: /Modo Moderador/i }).click();
    await page.getByTestId('start-match-btn').click();
    await page.getByRole('button', { name: 'Ir direto p/ Noite 1' }).click();
    await page.getByTestId('begin-night-steps-btn').click();

    await runModeratorNightUntilDawnWithKill(page);

    await expect(page.getByRole('heading', { name: 'Amanhecer na Vila' })).toBeVisible();
    await expect(page.getByTestId('dawn-reveal-rule-badge')).toContainText('será revelado');
    const revealedBadges = page.locator('[data-testid^="dead-player-role-"]');
    const badgeCount = await revealedBadges.count();
    expect(badgeCount).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < badgeCount; i++) {
      await expect(revealedBadges.nth(i)).not.toContainText('segredo');
    }
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('abre catálogo compartilhável pela URL com filtro da partida, visão geral e animações', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith('http://127.0.0.1')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(
      '/?catalogo=partida&papeis=lobisomem:2,vidente:1,vidente_aura:1,bruxa:1,cacador:1,aldeao:2',
    );
    await expect(page.getByRole('heading', { name: 'Catálogo de Papéis' })).toBeVisible();
    await expect(page.locator('[data-testid^="catalog-role-card-"]')).toHaveCount(6);
    await expect(page.getByTestId('catalog-role-qty-lobisomem')).toHaveText('2×');

    const overflowMatch = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowMatch).toBe(false);

    // Abre detalhe de personagem com SVG animado e reproduz spotlight
    await page.getByTestId('catalog-role-card-vidente_aura').click();
    await expect(page.getByTestId('catalog-role-detail')).toBeVisible();
    await page.getByTestId('catalog-play-spotlight-btn').click();
    await expect(page.getByTestId('role-spotlight-overlay')).toBeVisible();
    await page.getByTestId('role-spotlight-overlay').click();
    await expect(page.getByTestId('role-spotlight-overlay')).toBeHidden({ timeout: 3000 });
    await page.getByTestId('close-role-detail-btn').click();

    // Alterna para todos os 19 papéis
    await page.getByTestId('catalog-scope-all').click();
    await expect(page.locator('[data-testid^="catalog-role-card-"]')).toHaveCount(19);
    await page.getByTestId('catalog-go-to-game-btn').click();
    await expect(page.getByTestId('start-match-btn')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });
});
