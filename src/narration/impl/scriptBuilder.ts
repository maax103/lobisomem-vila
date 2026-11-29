import type {
  DawnNarrationInput,
  NarrationMode,
  NightCueInput,
  VictoryNarrationInput,
  VoteNarrationInput,
} from '../api/types';

function formatNameList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export function buildNarratorTestPhrase(): string {
  return 'A noite cai sobre a vila. Todos fechem os olhos e preparem seus argumentos.';
}

export function buildNightIntroSpeech(round: number, mode?: NarrationMode): string {
  if (mode === 'passar_celular') {
    if (round === 1) {
      return 'Cai a primeira noite na vila. Ninguém precisa fechar os olhos! Passem o celular na ordem da roda para cada jogador descobrir sua carta e já fazer sua primeira ação em segredo.';
    }
    return `Cai a noite número ${round}. Continuem de olhos abertos e passem o celular na ordem dos sobreviventes.`;
  }

  if (round === 1) {
    return 'Cai a primeira noite na vila. Todos fechem os olhos e façam silêncio absoluto.';
  }
  return `Cai a noite número ${round}. Todos os sobreviventes fecham os olhos agora.`;
}

export function buildPassTurnSpeech(playerName: string, isFirstTurn: boolean): string {
  if (isFirstTurn) {
    return `Começando pela ordem da roda: passe o celular para ${playerName}.`;
  }
  return `Passe o celular para ${playerName}.`;
}

export function buildNightStepSpeech(input: NightCueInput): string {
  switch (input.step) {
    case 'cupido':
      return 'Cupido, acorde em silêncio. Escolha duas pessoas para unir como amantes.';
    case 'amantes_reconhecimento':
      return 'Os amantes abrem os olhos brevemente para se reconhecerem. Depois, fechem os olhos.';
    case 'macons':
      return 'Maçons, abram os olhos e reconheçam quem faz parte da irmandade.';
    case 'lacaio':
      return 'Lacaio, acorde em silêncio e veja quem são os lobisomens que você deve proteger.';
    case 'guardiao':
      return input.round === 1
        ? 'Guardião, acorde e escolha quem receberá sua proteção nesta noite.'
        : 'Guardião, acorde e proteja um jogador diferente da noite passada.';
    case 'lobisomens':
      return 'Lobisomens, abram os olhos. Escolham em silêncio quem será a vítima desta noite.';
    case 'lobisomem_alfa':
      return 'Lobisomem Alfa, decida agora se deseja infectar a vítima em vez de eliminá-la.';
    case 'bruxa':
      return 'Bruxa, acorde em segredo. Veja o destino da noite e decida se usará uma poção.';
    case 'vidente':
      return 'Vidente, abra os olhos e escolha um jogador para revelar exatamente qual é o papel dele.';
    case 'vidente_aura':
      return 'Vidente de Aura, abra os olhos e escolha um jogador para saber se ele pertence à alcateia ou é inocente.';
    case 'lider_culto':
      return 'Líder de Culto, acorde e escolha mais uma pessoa para entrar no seu culto.';
  }
}

export function buildNightSleepSpeech(step: NightCueInput['step']): string {
  switch (step) {
    case 'cupido':
      return 'Cupido, feche os olhos.';
    case 'amantes_reconhecimento':
      return 'Amantes, voltem a dormir.';
    case 'macons':
      return 'Maçons, fechem os olhos.';
    case 'lacaio':
      return 'Lacaio, feche os olhos.';
    case 'guardiao':
      return 'Guardião, feche os olhos.';
    case 'lobisomens':
      return 'Lobisomens, fechem os olhos.';
    case 'lobisomem_alfa':
      return 'Lobisomem Alfa, volte a dormir.';
    case 'bruxa':
      return 'Bruxa, feche os olhos.';
    case 'vidente':
      return 'Vidente, feche os olhos.';
    case 'vidente_aura':
      return 'Vidente de Aura, feche os olhos.';
    case 'lider_culto':
      return 'Líder de Culto, feche os olhos.';
  }
}

export function buildDawnSpeech(input: DawnNarrationInput): string {
  const parts: string[] = [
    input.mode === 'passar_celular'
      ? `O sol nasce para o dia ${input.round}! Todos os turnos secretos foram registrados. Veja o que aconteceu na madrugada.`
      : `O sol nasce para o dia ${input.round}. Todos podem abrir os olhos.`,
  ];

  if (input.victimNames.length === 0) {
    if (input.savedFromAttack) {
      parts.push('Houve um ataque na madrugada, mas alguém foi salvo a tempo. Ninguém morreu.');
    } else if (input.elderSurvived) {
      parts.push('Um rugido ecoou na escuridão, mas o Ancião resistiu ao ataque. Ninguém morreu.');
    } else if (!input.convertedToWolf) {
      parts.push('A madrugada foi tranquila e ninguém foi eliminado.');
    }
  } else if (input.victimNames.length === 1) {
    const revealed = input.revealedVictims?.[0];
    if (revealed) {
      parts.push(`Infelizmente, a vila acordou sem ${revealed.name}. Seu papel revelado é ${revealed.roleName}.`);
    } else {
      parts.push(`Infelizmente, a vila acordou sem ${input.victimNames[0]}.`);
    }
  } else if (input.revealedVictims && input.revealedVictims.length > 0) {
    parts.push(
      `Uma noite trágica: a vila perdeu ${formatNameList(
        input.revealedVictims.map((victim) => `${victim.name} (${victim.roleName})`),
      )}.`,
    );
  } else {
    parts.push(`Uma noite trágica: a vila perdeu ${formatNameList(input.victimNames)}.`);
  }

  if (input.convertedToWolf) {
    parts.push('Um uivo diferente ecoou na madrugada: a alcateia pode ter ganhado um novo aliado.');
  }
  if (input.spyCaught) {
    parts.push('Alguém se arriscou a espiar a alcateia nas sombras e acabou descoberto.');
  }

  return parts.join(' ');
}

export function buildHunterRevengeSpeech(hunterName: string): string {
  return `Antes de cair, ${hunterName} saca sua arma como Caçador. Escolha quem levará o último tiro!`;
}

export function buildDebateStartSpeech(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes));
  return `O debate está aberto! Vocês têm ${rounded} ${rounded === 1 ? 'minuto' : 'minutos'} para descobrir os culpados.`;
}

export function buildDebateWarningSpeech(): string {
  return 'Atenção, vila: restam apenas trinta segundos para fechar a discussão!';
}

export function buildDebateTimeUpSpeech(): string {
  return 'Tempo esgotado! Encerrem o debate e preparem a votação da vila.';
}

export function buildVoteEliminationSpeech(input: VoteNarrationInput): string {
  if (!input.eliminatedName) {
    return 'A votação terminou sem consenso. Ninguém foi eliminado hoje.';
  }
  if (input.roleName) {
    return `A vila decidiu eliminar ${input.eliminatedName}. Seu papel revelado é ${input.roleName}.`;
  }
  return `A vila decidiu eliminar ${input.eliminatedName}.`;
}

export function buildVictorySpeech(input: VictoryNarrationInput): string {
  return `Fim de jogo! ${input.winnerTitle} ${input.reason}`;
}
