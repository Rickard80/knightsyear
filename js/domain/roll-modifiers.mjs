import { includeMarkupIf } from '../utils/text.mjs';
import { KNIGHT_STATUS } from './campaign-options.mjs';

export const ROLL_MODIFIER = Object.freeze({
  KnightStatus:'knightStatus', Fortune:'fortune', Questing:'questing', Love:'bliss', Plunder:'plunder', Carry:'carry'
});

export const STATUS_BONUSES = Object.freeze({
  [ROLL_MODIFIER.KnightStatus]:Object.freeze({ [KNIGHT_STATUS.Knight]:2, [KNIGHT_STATUS.Landed]:4 }),
  [ROLL_MODIFIER.Fortune]:Object.freeze({ [KNIGHT_STATUS.Knight]:5, [KNIGHT_STATUS.Landed]:10 }),
  [ROLL_MODIFIER.Questing]:Object.freeze({ [KNIGHT_STATUS.Knight]:2, [KNIGHT_STATUS.RoundTable]:4 })
});

export const LOVE_BONUSES = Object.freeze({ None:0, Love:2, MutualLove:4 });
export const PLUNDER_BONUS_PER_TRAIT = 1;
export const TILT_SUCCESS_BONUS = 3;

export function signedRollModifier(modifier) {
  if (modifier < 0) return `−${Math.abs(modifier)}`;
  return includeMarkupIf(modifier > 0, `+${modifier}`);
}

export function describeModifier(modifierStr) {
  const statusBonuses = STATUS_BONUSES[modifierStr];
  if (statusBonuses) return Object.entries(statusBonuses).map(([statusStr, bonus]) => `+${bonus} ${statusStr}`).join(', ');
  if (modifierStr === ROLL_MODIFIER.Love) return `+${LOVE_BONUSES.Love} Love, +${LOVE_BONUSES.MutualLove} mutual Love`;
  if (modifierStr === ROLL_MODIFIER.Plunder) return `+${PLUNDER_BONUS_PER_TRAIT} per selected plunder Trait`;
  if (modifierStr === ROLL_MODIFIER.Carry) return 'Carry the plunder bonus';
  return undefined;
}
