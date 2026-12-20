import { createRound, step as stepRound } from './game.js';
import { botInput, makeBot } from './bot.js';
import { character as comic, drawSnowball } from './graphics.js';
import { rankPlayers } from './session.js';

const duration = 90;

export default {
  id: 'snowball',
  name: 'Snowball Fight',
  host: null,
  blurb: 'Freeze the others and be the last one standing.',
  howTo: ['Hold throw for repeat shots. Three hits cost a life!', 'Build cover and use your special when the meter fills.'],
  controls: { move: 'Move and aim', a: 'Throw', b: 'Build', c: 'Special' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const cfg = participants.map(({ character, isBot, team, skill }) => ({
      comic: comic(character), isBot, team, skill,
    }));
    const round = createRound(cfg, { mode: 'classic', time: duration, lives: 2, rng });
    round.phase = 'play';
    return {
      round, brains: participants.map((p) => makeBot(p.skill, rng)),
      repeat: participants.map(() => 0),
      outAt: participants.map(() => null), finished: false, ranking: null, events: round.events,
    };
  },

  step(state, inputs, dt) {
    const { round } = state;
    stepRound(round, inputs.map((input,i) => {
      // Preserve every tap. Holding repeats at a slower cadence than tapping.
      state.repeat[i]=Math.max(0,state.repeat[i]-dt);
      const fire=input.a || (input.aHeld && !state.repeat[i]);
      if(fire)state.repeat[i]=.38;
      return {...input, throw:fire, build:input.b, special:input.c};
    }), dt);
    round.players.forEach((p, i) => {
      if (p.out) state.outAt[i] ??= round.playT;
    });
    if (round.phase !== 'over' && round.playT < duration - 1e-8) return;
    state.finished = true;
    state.ranking = rankPlayers(round.players, (p, i) => [
      Number(!p.out), state.outAt[i] ?? round.playT, p.lives, p.stats.hits,
    ], (p) => `${p.stats.hits} hits · ${p.lives} ${p.lives === 1 ? 'life' : 'lives'} left`);
  },

  bot(state, i, dt) {
    const raw = botInput(state.round, state.round.players[i], state.brains[i], dt);
    return { ...raw, a: raw.throw, b: raw.build, c: raw.special };
  },

  onEvents(g, events) {
    g.renderer.handleEvents(events);
  },

  draw(g, state, dt) {
    drawSnowball(g, state.round, dt);
  },
};
