import { expect, test } from '@playwright/test';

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

    // Abre guia dos 18 personagens e fecha
    await page.getByRole('button', { name: '18 Papéis' }).click();
    await expect(page.getByText('Guia dos 18 Personagens')).toBeVisible();
    await expect(page.getByText('Lobisomem Alfa')).toBeVisible();
    await expect(page.getByText('Bobo da Corte')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar guia de personagens' }).click();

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
    expect(roleCardsAudit.length).toBe(18);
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

    // Configura modo sem voz externa no CI e Modo Moderador para testar o ciclo todo
    await page.getByRole('button', { name: /Voz & Mesa/i }).click();
    await page.getByRole('button', { name: 'Só Texto' }).click();
    await page.getByRole('button', { name: /Modo Moderador/i }).click();

    // Inicia partida
    await page.getByTestId('start-match-btn').click();
    await expect(page.getByText('Distribuição Secreta')).toBeVisible();
    await page.getByRole('button', { name: 'Ir direto p/ Noite 1' }).click();

    // Noite 1
    await expect(page.getByText('A Vila Dorme')).toBeVisible();
    await expect(page.getByTestId('narrator-caption')).toContainText('primeira noite');
    await page.getByTestId('begin-night-steps-btn').click();

    for (let guard = 0; guard < 10; guard++) {
      if (await page.getByText('Amanhecer na Vila').isVisible()) break;
      const title = (await page.getByTestId('night-step-title').textContent()) ?? '';
      if (title.includes('Guardião') || title.includes('Alcateia')) {
        await page.locator('[data-testid^="night-target-"]').first().click();
        await page.getByTestId('confirm-night-step-btn').click();
      } else if (title.includes('Vidente')) {
        await page.locator('[data-testid^="night-target-"]').nth(1).click();
        await page.getByTestId('seer-reveal-btn').click();
        await page.getByTestId('confirm-night-step-btn').click();
      } else {
        await page.getByTestId('confirm-night-step-btn').click();
      }
    }

    await expect(page.getByText('Amanhecer na Vila')).toBeVisible();
    await page.getByTestId('open-debate-btn').click();
    await expect(page.getByTestId('debate-timer')).toBeVisible();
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

    // Ativa Só Texto e verifica que revelar papel do votado começa desmarcado
    await page.getByRole('button', { name: /Voz & Mesa/i }).click();
    await page.getByRole('button', { name: 'Só Texto' }).click();
    await expect(page.getByTestId('mode-passar-celular-btn')).toContainText('Padrão');
    await expect(page.getByTestId('toggle-reveal-voted-role')).not.toBeChecked();

    // Ao iniciar partida, vai direto para a Noite 1 (sem etapa separada de só revelar cartas)
    await page.getByTestId('start-match-btn').click();
    await expect(page.getByText('Distribuição Secreta')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Noite 1 na Vila' })).toBeVisible();
    await expect(page.getByTestId('narrator-caption')).toContainText('Ninguém precisa fechar os olhos');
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

    for (const expectedName of expectedOrder) {
      await expect(page.getByTestId('pass-turn-player-name')).toHaveText(expectedName);
      await page.getByTestId('unlock-pass-turn-btn').click();
      await expect(page.getByTestId('first-night-role-card')).toBeVisible();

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
    await expect(page.getByTestId('narrator-caption')).toContainText('turnos secretos');
    await expect(page.getByTestId('narrator-caption')).not.toContainText('abrir os olhos');

    await page.getByTestId('open-debate-btn').click();
    await page.getByTestId('go-to-vote-btn').click();
    await expect(page.getByTestId('vote-reveal-rule-badge')).toContainText('permanece em segredo');

    await page.locator('[data-testid^="vote-candidate-"]').first().click();
    await page.getByTestId('confirm-vote-eliminate-btn').click();
    await expect(page.getByTestId('narrator-caption')).toContainText('permanece em segredo');
    await expect(page.getByTestId('narrator-caption')).not.toContainText('papel revelado');

    if (await page.getByText('Último Tiro do Caçador').isVisible()) {
      await page.locator('[data-testid^="hunter-target-"]').first().click();
      await page.getByTestId('confirm-hunter-shot-btn').click();
    }

    await expect(page.getByRole('heading', { name: 'Noite 2 na Vila' })).toBeVisible();
    await expect(page.getByTestId('voted-summary-badge')).toContainText('papel em segredo');
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });
});
