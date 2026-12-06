export const tables = {};
export const NO_TRAINING_RESULT = 'You receive no training this year.';
export const challengeStakes = Object.freeze({
  '40':{ wager:'Courting.', objective:'begin courting' },
  '44':{ wager:'Peasant rape accusation.', objective:'clear your name of the accusation' },
  '46':{ wager:'Freedom.', objective:'prove your innocence', verdict:'You are found guilty.' },
  '50':{ wager:'Wife’s chastity.', objective:'vindicate your wife’s chastity' }
});
export const extraAgingRoll = { kind:'Aging Roll', label:'Make an extra aging roll during Aging Your Knight.' };
export const AFFAIR_FOLLOW_UP = 'Affair Follow-up';

const NO_ROLL_MODIFIER = null;
const NO_TABLE_NOTE = null;
const NO_FIXED_CHECK_ABILITY = null;
const NO_FUMBLE_FOLLOW_UP = null;
const NO_LUCK_PREAMBLE = '';

const attributeNames = {
  SIZ:'Size', DEX:'Dexterity', STR:'Strength', CON:'Constitution', APP:'Appearance', HP:'Hit Points'
};
const attributes = Object.keys(attributeNames);
export const knightAttributes = attributes.filter((name) => name !== 'HP');
const traits = 'Chaste Energetic Valorous Lustful Temperate Proud Humble Just Prudent Forgiving Merciful Indulgent Trusting Selfish Suspicious Pious Generous Modest Vengeful Arbitrary Lazy Cruel Worldly Deceitful Honest'.split(' ');
const canonicalNames = new Map([...attributes, ...traits].map((name) => [name.toLowerCase(), name]));
for (const [name, label] of Object.entries(attributeNames)) canonicalNames.set(label.toLowerCase(), name);
export const ability = (nameStr) => canonicalNames.get(nameStr.toLowerCase()) || nameStr;
export function abilityDisplayName(nameStr) {
  const name = ability(nameStr);
  return Object.hasOwn(attributeNames, name) ? attributeNames[name] : nameStr;
}
export function abilityKind(nameStr) {
  const name = ability(nameStr);
  if (attributes.includes(name)) return 'Attribute';
  if (traits.includes(name)) return 'Trait';
  if (/^(Loyalty|Love|Honor|Hospitality|Hate|Devotion|Fear|Amor)(\b|\s|\()/.test(name)) return 'Passion';
  return 'Skill';
}

export const rollMarker = /\{\{(\d+)d(\d+)(?: × (\d+))?(?:\+(\d+))?\}\}/g;
function result(textStr, nextArr = [], effectsArr = [], checksArr = []) {
  const dice = Array.from(textStr.matchAll(rollMarker), ([, count, die, multiplier = 1, add = 0]) =>
    ({ die:Number(die), count:Number(count), multiplier:Number(multiplier), add:Number(add) }));
  return { text: textStr, next: nextArr, effects: effectsArr, checks: checksArr, ...(dice.length ? { dice } : {}) };
}
const record = (kindStr, labelStr, amount, unitStr) => ({ kind: kindStr, label: labelStr, amount, unit: unitStr });
const glory = (amount) => record('Glory', 'Glory', amount);
const money = (amount) => record('Money', 'Treasury', amount, '£');
const score = (nameStr, amount) => record('Ability', ability(nameStr), amount);
const item = (labelStr, amount) => record('Item', labelStr, amount);
const relation = (labelStr) => record('Relationship', labelStr);
const event = (labelStr) => record('Event', labelStr);
const check = (nameStr, count = 1, conditionStr) => ({ name: nameStr && ability(nameStr), count, condition: conditionStr });
const rows = (...resultsArr) => resultsArr.map((entry, index) => [String(index + 1), typeof entry === 'string' ? result(entry) : entry]);
const roll = (die, rowsArr, modifierStr, instructionStr, count = 1) => ({ type: 'die', die, rows: rowsArr, modifier: modifierStr, instruction: instructionStr, count });
const choose = (instructionStr, rowsArr) => ({ type: 'choice', rows: rowsArr, instruction: instructionStr });
const manual = (instructionStr, rowsArr = [['Record ruling', result('Gamemaster ruling recorded.')]]) => ({ ...choose(instructionStr, rowsArr), type: 'manual' });
const test = (namesArr, resultsArr, instructionStr) => ({ type: 'ability', abilities: namesArr.map(ability), rows: ['Fumble', 'Failure', 'Success', 'Critical'].map((key, index) => [key, resultsArr[index]]), instruction: instructionStr });
const route = (idStr, labelStr, instructionStr) => result(labelStr || tables[idStr]?.title || idStr, [instructionStr ? { id: String(idStr), context: { instruction: instructionStr } } : String(idStr)]);
const select = (promptStr, idsArr) => choose(promptStr, idsArr.map((id) => [tables[id]?.title || labels[id] || id, route(id, 'Continue to ' + (tables[id]?.title || labels[id] || id) + '.')]));
const status = (wedObj, unwedObj) => ({ type: 'context', field: 'marriage', variants: { Married: wedObj, Unwed: unwedObj } });
const suited = (courtObj, otherwiseObj) => ({ type: 'context', field: 'courtship', variants: { Courting: courtObj, 'Not courting': otherwiseObj } });
const labels = {
  yearly:'Yearly Events', summer:'Summer Solo', 1:'Vassal Duty', 2:'Liege Court',
  3:'Adventure', 4:'Questing', 5:'Generic', 6:'Fumble', 7:'Hurt (physical)', 8:'Stricken (emotional)',
  9:'Loot', 10:'Love', 11:'Bandits', 12:'Chore', 13:'Insulted', 14:'Loss', 15:'Conflict', 16:'Guest',
  17:'Amuse', 18:'Garrison', 19:'Fight', 20:'Hideout', 21:'Skirmish', 22:'Conquest', 23:'Muster',
  24:'Patrol', 25:'Tournament (small)', 26:'Hunt', 27:'Companion', 28:'Challenge', 29:'Knighthood',
  31:'Chivalry', 32:'Victory', 34:'Good Fortune', 35:'Friend', 36:'Relations', 37:'Saga Event',
  38:'Enemy', 39:'Bad Fortune', 40:'Woo', 41:'Courting', 42:'Deed', 43:'Proposal', 44:'Flirt',
  45:'Joy', 46:'Affair', 47:'Dejection', 48:'Bliss', 49:'Bastard', 50:'Lover, rumored', 51:'Tragedy', 52:'Divorce'
};
function table(id, stepObj, noteStr, stepsObj = {}) {
  tables[id] = { id: String(id), title: labels[id], page: id === 'yearly' || Number(id) >= 34 ? 1 : 2, ...stepObj, note: noteStr, steps: stepsObj };
}
function sub(id, stepStr, contextObj) { return { id: String(id), step: stepStr, context: contextObj }; }
function repeated(id, stepStr, count) { return Array.from({ length: count }, (_, index) => sub(id, stepStr, { instruction: 'Roll ' + (index + 1) + ' of ' + count + '.' })); }
const luckHandoff = 'Report to the GM for a Luck roll.';
const endWithLuck = (textStr = NO_LUCK_PREAMBLE, effectsArr = []) => result([textStr, luckHandoff].filter(Boolean).join(' '), [], effectsArr);
function gate(nameStr, yesObj, noObj, instructionStr) { return test([nameStr], [noObj, noObj, yesObj, yesObj], instructionStr); }
const g = (textStr, amount, nextArr = [], checksArr = []) => result(textStr, nextArr, [glory(amount)], checksArr);
const a = (textStr, nameStr, amount, nextArr = []) => result(textStr, nextArr, [score(nameStr, amount)]);
const m = (textStr, amount, nextArr = []) => result(textStr, nextArr, [money(amount)]);
const e = (textStr, nextArr = [], checksArr = []) => result(textStr, nextArr, [event(textStr)], checksArr);
const agingResult = (textStr = extraAgingRoll.label) => result(textStr, [], [extraAgingRoll]);
const rel = (textStr, nextArr = [], checksArr = []) => result(textStr, nextArr, [relation(textStr)], checksArr);
const i = (textStr, nameStr, amount = 1, nextArr = []) => result(textStr, nextArr, [item(nameStr, amount)]);
function rolled(textStr, rollEffects, nextArr = [], sign = 1) {
  const entry = result(textStr, nextArr);
  const effects = [rollEffects].flat();
  return { ...entry, dice:entry.dice.map((dice, index) => ({ ...dice, effect:effects[index], sign })) };
}
const moneyRoll = (textStr, sign = 1, nextArr = []) => rolled(textStr, money(0), nextArr, sign);
const amountRoll = (textStr, labelStr, nextArr = [], kindStr = 'Event') => rolled(textStr, record(kindStr, labelStr, 0), nextArr);
const question = (textStr, nextArr = [], effectsArr = [], checksArr = []) => ({ ...result(textStr, nextArr, effectsArr, checksArr), ruling: true });
const ranked = ({ names: namesArr, results: resultsArr, critical, fumble = '6', failPenalty, instruction, allow = namesArr.length }) => {
  const variants = resultsArr.map((entry, index) => [String(index), typeof entry === 'string' ? e(entry) : entry]);
  return {
    type: 'pool', abilities: namesArr.map(ability), rollsAllowed: allow, critical, fumble, failPenalty,
    rows: variants, instruction: instruction || 'Roll the listed abilities. Apply the recorded outcomes to the numbered result.'
  };
};

table('yearly', roll(20, [
  ['1–5', route(34, 'Good Fortune')], ['6–7', route(35, 'Friend')], ['8–12', route(36, 'Relations')],
  ['13', route(37, 'Saga Event')], ['14–15', route(38, 'Enemy')], ['16–20', route(39, 'Bad Fortune')]
], NO_ROLL_MODIFIER));

table(34, roll(20, rows(
  result('Test Valorous.', [sub(34, 'valorous')]),
  i('Receive a courser.', 'Courser'), i('Receive chainmail.', 'Chainmail'),
  result('A trial raises Honor and Valorous by 1.', [], [score('Honor', 1), score('Valorous', 1)]),
  i('Inherit a claim on a manor.', 'Claim on a manor'), route(9, 'Gain loot with plunder.'),
  e('Cure all family frailty.'), question('Find a courtly mentor for {{2d6}} years.', [], [], [check(NO_FIXED_CHECK_ABILITY)]),
  question('Find a weapon master for {{2d6}} years.', [], [], [check(NO_FIXED_CHECK_ABILITY)]),
  { ...rolled('Choose a new skill. Its starting value is {{2d6}}.', score('New skill', 0)), nameEffect:'Skill' },
  result('Test Loyalty (Lord).', [sub(34, 'loyalty')]), route(27, 'Gain a companion.'),
  result('Roll twice and choose one result.', [sub(34, 'twice')]), i('Receive a yearly toll gift of £1.', 'Yearly toll gift (£1)'),
  endWithLuck('The liege gives a gift.'), e('Gain a +1 blessing until Christmas.'),
  question('A wise hermit grants six Trait checks.', [], [], [check(NO_FIXED_CHECK_ABILITY, 6)]),
  result('Report to the GM to roll three kin events and select one'), question('Start a new Passion.'), i('Receive five free servants.', 'Free servant', 5),
  result('Test Hospitality.', [sub(34, 'hospitality')]), g('Your tale becomes a popular song.', 500),
  moneyRoll('Find {{1d6}}£ in coins.'), result('Resolve the result for your marital status.', [sub(34, 'marriage')]),
  result('Your liege’s child becomes your squire. Gain a £2 allowance.', [], [relation('Liege’s child as squire'), money(2)]),
  result('Test Honor.', [sub(34, 'honor')]),
  i('Receive five infantry with farms to support them.', 'Infantry with supporting farm', 5),
  m('Receive £10 for a project.', 10), question('You may pay £1 to gain 1 population.'), amountRoll('A larger demesne brings in {{1d6}}£.', 'Demesne income (£)')
), 'fortune'), NO_TABLE_NOTE, {
  valorous: test(['Valorous'], [
    amountRoll('Gain {{1d6}} goods.', 'Goods', [], 'Item'), route(9, 'Gain loot.'),
    i('Receive a yearly toll gift of £2.', 'Yearly toll gift (£2)'), i('Receive a yearly toll grant of £2.', 'Yearly toll grant (£2)')
  ].map((entry) => ({ ...entry, checks: [check('Valorous', 1, 'Confirm eligibility for the shield printed beside the roll.')] }))),
  loyalty: test(['Loyalty (Lord)'], [route(16, 'Become a guest.'), i('Receive a charger.', 'Charger'),
    i('Your allowance rises by £2.', 'Allowance increase (£2)'), i('Receive a manor.', 'Manor')
  ].map((entry) => ({ ...entry, checks: [check('Loyalty (Lord)', 1, 'Confirm eligibility for the shield printed beside the roll.')] }))),
  twice: { type: 'sample', target: '34', die: 20, count: 2, modifier: 'fortune', instruction: 'Roll twice on Good Fortune, then choose the result to keep.' },
  hospitality: test(['Hospitality'], [amountRoll('Gain {{1d6}} goods.', 'Goods', [], 'Item'), i('Receive a hunting courser.', 'Hunting courser'),
    rel('Gain a free named squire.'), amountRoll('Gain {{1d6}} companions. Resolve Companion for each.', 'Companions', ['27'])
  ].map((entry) => ({ ...entry, checks: [check('Hospitality', 1, 'Confirm eligibility for the shield printed beside the roll.')] }))),
  marriage: status(choose('Record your spouse’s increased allowance.', [['Record allowance', i('Your spouse’s allowance increases by £2.', 'Spouse’s allowance increase (£2)')]]),
    choose('Start Courting with +5 Status.', [['Continue to Courting', route(41, 'Begin Courting with +5 Status.', 'Apply +5 Status in Courting.')]])),
  honor: test(['Honor'], [amountRoll('Receive {{3d6}}£ of goods.', 'Goods (£)', [], 'Item'), route(9, 'Receive loot.'),
    rel('Receive a journeyman.'), rel('Receive a master.')
  ].map((entry) => ({ ...entry, checks: [check('Honor', 1, 'Confirm eligibility for the shield printed beside the roll.')] })))
});

table(35, roll(6, rows(
  question('Befriend the cook and gain +1 to a statistic.', [], [relation('Friend: the cook')]),
  rel('Befriend a maid who supplies gossip.'), rel('Befriend a named rider.'),
  rel('Befriend a mentor.', [], [check(NO_FIXED_CHECK_ABILITY, 1, 'The benefit is one experience check per year, starting with this year.')]),
  rel('Befriend a mercenary who offers three favors.'), route(27, 'Gain a companion.'), rel('Befriend a master burgher.'),
  rel('Befriend a named knight.'),
  result('Befriend the liege’s son. Report to the GM that you need {{1d6}} order benefit.', [], [relation('Friend: liege’s son')]),
  rel('Make a pact with a neighbor.')
), 'knightStatus'));

table(36, status(
  test(['Chaste', 'Love (Wife)'], [route(51, 'Tragedy'), route(44, 'Flirt'), route(45, 'Joy'), route(48, 'Bliss')]),
  test(['Lustful'], [route(41, 'Courting'), route(40, 'Woo'), route(44, 'Flirt'), route(46, 'Affair')])
));

table(37, roll(20, rows(...[
  'A lord who knights you will die horribly.', 'A miracle will occur if you are knighted.', 'Warning of an eye for an eye.',
  'Prediction that you will own land.', 'Prediction that you will lose everything.', 'Your child receives a godparent’s gift.',
  'Your child receives a godparent’s curse.', 'You bear the fairy sign.', 'Prediction that you will betray your lord.',
  'A Passion will save the day.', 'Warning against fighting.', 'Your horse is intelligent.', 'Do penance or die.',
  'A pilgrimage is foretold.', 'A warning concerning your spouse.', 'A divine sign.', 'Your son will die if knighted.',
  'Your highest Trait will change defeat into victory.', 'You are foretold to die alone.', 'You find an object of destiny.',
  'You will fall in the next war.', 'Trust fate in your next battle.', 'Your kin will deny you.', 'Your squire will be a hero.',
  'A friend will refuse you three times in need.', 'Ten years of peace in the land.', 'A famine is foretold.',
  'Build a chapel to enrich the land and receive a boon.', 'The clergy will flee the fief.', 'Your land will become a place of pilgrimage.'
].map((entry) => e(entry))), 'fortune'));

table(38, roll(6, rows(...['A romantic rival.', 'A rival in ambition.', 'Someone seeks revenge for a deed.', 'Someone’s strong Passion was slighted.', 'A family enemy or feud.', 'A former friend, lover, or companion.'].map((entry) => result(entry, [sub(38, 'power')])))), NO_TABLE_NOTE, {
  power: roll(6, [['1', result('Servant or burgher.', [sub(38, 'where')])], ['2–3', result('Lower rank.', [sub(38, 'where')])], ['4–5', result('Equal rank.', [sub(38, 'where')])], ['6', result('Higher rank.', [sub(38, 'where')])]], NO_ROLL_MODIFIER, 'Roll enemy status or power.'),
  where: roll(6, [['1', result('Your household.', [sub(38, 'who')])], ['2–3', result('Your liege’s court.', [sub(38, 'who')])], ['4', result('The king’s court.', [sub(38, 'who')])], ['5', result('A random foreign court.', [sub(38, 'who')])], ['6', result('A barbarian court.', [sub(38, 'who')])]], NO_ROLL_MODIFIER, 'Roll where the enemy is found.'),
  who: roll(6, [['1–3', result('They hate you.', [sub(38, 'anger')])], ['4–6', result('You hate each other.', [sub(38, 'anger')])]], NO_ROLL_MODIFIER, 'Roll who is angry.'),
  anger: roll(6, rows(...['Seeks death now.', 'Seeks death at the right time.', 'Openly thwarts you at every opportunity.', 'Hides their hate and plots for years.', 'Undermines you indirectly.', 'Feels righteous animosity.'].map((entry) => rel('Enemy: ' + entry))), NO_ROLL_MODIFIER, 'Roll the depth of the enemy’s anger.')
});

table(39, roll(20, rows(
  i('Lose your knight’s sword, then test Energetic.', 'Knight’s sword', -1, [sub(39, 'sword')]),
  rolled('Gamble away {{2d6 × 10}} denarii.', record('Money', 'Treasury', 0, 'd'), [], -1),
  e('Rot adds +2 Frail to all your horses.'), question('Lose {{1d6}} points from a skill. Confirm which skill.'),
  rel('Lose a friend or companion.'), question('Your debt equals Maintenance.'), e('Sickness adds +1 Frail to your family.'),
  a('An accident costs 1 APP.', 'APP', -1), e(NO_TRAINING_RESULT), a('Disease costs 1 CON.', 'CON', -1),
  result('Resolve the result for your marital status.', [sub(39, 'marriage')]), a('Disease costs 1 STR.', 'STR', -1),
  e('Suffer a −1 curse until Christmas.'), e('Rats halve the value of your cloth.'), route(8, 'Calamity leaves you stricken.'),
  route(7, 'An accident leaves you hurt.'), e('Your main horse breaks a leg.'), i('Lose a family heirloom.', 'Family heirloom', -1),
  i('A horse dies in an accident.', 'Horse', -1), rel('A companion or servant dies.'),
  amountRoll('Owe a lender {{1d6}}£ at 20% interest.', 'Debt to lender (£)'),
  e('Rust costs 1 armor point.'), amountRoll('All horses gain {{1d6}} Frail.', 'Frail per horse'),
  result('Pay or lose armor.', [sub(39, 'armor')]), result('Pay or lose a horse.', [sub(39, 'horse')]),
  moneyRoll('This year’s losses increase by {{1d6}}£.', -1),
  result('Fight or take a 2d6£ loss.', [sub(39, 'fight')]), question('Fortification or demesne declines by 1.'),
  moneyRoll('Fire in the demesne costs {{1d6}}£.', -1), rel('A neighbor starts a blood feud.')
), 'fortune'), NO_TABLE_NOTE, {
  sword: gate('Energetic', result('You avoid insult.'), route(13, 'You are insulted.')),
  marriage: status(choose('Rumors of a lover.', [['Continue to Lover', route(50, 'Rumors of a lover.')]]),
    choose('Lose a Love or Amor.', [['Record loss', rel('Lose a Love or Amor.')]])),
  armor: choose('Pay to retain your armor?', [['Pay', moneyRoll('Pay {{1d6}}£.', -1)], ['Lose armor', i('Lose your armor.', 'Armor', -1)]]),
  horse: choose('Pay to retain your horse?', [['Pay', moneyRoll('Pay {{1d6}}£.', -1)], ['Lose horse', i('Lose your horse.', 'Horse', -1)]]),
  fight: choose('Fight or accept the loss.', [['Fight', route(19, 'Fight.')], ['Take the loss', moneyRoll('Lose {{2d6}}£.', -1)]])
});

const generic = (textStr, nextArr = [], contextObj) => result(textStr, [sub(5, undefined, contextObj), ...nextArr]);
const gmGeneric = (textStr) => generic(textStr, [], { noGlory: true });
const summerOptions = [
  ['Generic at home', route(5, 'A Generic solo at home.')], ['Vassal Duty', route(1, 'Vassal Duty.')],
  ['Liege Court', route(2, 'Liege Court.')], ['Adventure', route(3, 'Adventure.')],
  ['By marital status', result('Use the result for your marital status.', [sub('summer', 'marriage')])]
];
table('summer', {
  ...roll(6, [
    ...summerOptions.map((entryArr, index) => [String(index + 1), entryArr[1]]),
    ['6', result('The player selects one of the preceding results.', [sub('summer', 'pick')])]
  ], NO_ROLL_MODIFIER, 'Let the GM choose the solo or roll 1d6.'),
  alternative: sub('summer', 'pick')
}, NO_TABLE_NOTE, {
  pick: choose('Select a Summer Solo result.', summerOptions),
  marriage: status(select('Choose Adventure or Questing.', ['3', '4']), choose('Follow Love.', [['Love', route(10, 'Follow Love.')]]))
});
table(1, roll(6, rows(
  result('Test Awareness.', [sub(1, 'bandits')]), generic('Serve a knight.'), result('Test Riding.', [sub(1, 'patrol')]),
  generic('A bout with loot.', ['9']), result('Test Valorous.', [sub(1, 'garrison')]), generic('Guard duty.'),
  result('Choose Conflict or Generic.', [sub(1, 'select')]), generic('Fight barbarians.'),
  route(23, 'Report to the GM to roll make a kin survival check'), generic('Resolve a Generic solo and gain an enemy.', ['38'])
), 'knightStatus'), NO_TABLE_NOTE, {
  bandits: gate('Awareness', route(11, 'Bandits.'), route(12, 'Chore.')),
  patrol: gate('Riding', route(24, 'Patrol.'), route(12, 'Chore.')),
  garrison: gate('Valorous', route(18, 'Garrison.'), route(5, 'Generic.')),
  select: select('Choose Conflict or Generic.', ['15', '5'])
});

table(2, roll(6, rows(
  { ...rolled('Choose a courtly skill below 10 and increase it by {{1d6}}.', score('Courtly skill', 0)), nameEffect:'Skill', currentScoreMax:9 }, generic('Help the servants.'),
  result('Test Courtesy.', [sub(2, 'amuse')]), endWithLuck('Receive a gift of Luck.'),
  result('Test Loyalty (Lord).', [sub(2, 'guest')]), generic('Entertain the lord.'),
  result('Choose Amuse or Garrison.', [sub(2, 'amuse-garrison')]), generic('Attend a feast without combat.'),
  result('Choose Conflict or Patrol.', [sub(2, 'conflict-patrol')]), m('A Generic solo and +£1 demesne income.', 1, ['5'])
), 'knightStatus'), NO_TABLE_NOTE, {
  amuse: gate('Courtesy', route(17, 'Amuse.'), route(12, 'Chore.')),
  guest: gate('Loyalty (Lord)', route(16, 'Guest.'), route(5, 'Generic.')),
  'amuse-garrison': select('Choose Amuse or Garrison.', ['17', '18']),
  'conflict-patrol': select('Choose Conflict or Patrol.', ['15', '24'])
});
table(3, roll(6, rows(
  result('Choose Bandits or Patrol.', [sub(3, 'bandits-patrol')]), generic('Help a knight.'),
  result('Choose Hideout or Garrison.', [sub(3, 'hideout-garrison')]), generic('A duel and a relations event.', ['36']),
  result('Test Courtesy.', [sub(3, 'hunt')]), generic('A religious trial.'),
  route(25, 'Your liege holds a tournament.'), generic('Make things right.'), route(4, 'Roll Questing.'),
  generic('A Generic solo and a companion.', ['27'])
), 'knightStatus'), NO_TABLE_NOTE, {
  'bandits-patrol': select('Choose Bandits or Patrol.', ['11', '24']),
  'hideout-garrison': select('Choose Hideout or Garrison.', ['20', '18']),
  hunt: gate('Courtesy', route(26, 'Hunt.'), route(5, 'Generic.'))
});

table(4, roll(6, rows(
  route(29, 'Quest of Knighthood.'), generic('A Generic quest for Guenevere.'),
  result('Quest of Challenge.', [sub(28, undefined, { followOnResult:{
    wins:['Won'], onWin:[], onLoss:[], onLossEffects:[extraAgingRoll]
  } })]),
  generic('A Generic quest with Good Fortune.', ['34']), route(31, 'Quest of Chivalry.'), g('A Generic quest for the king.', 25, ['5']),
  route(25, 'Quest of Tournament.'), g('A Generic quest for Arthur.', 100, ['5']),
  route(32, 'Quest of Victory.'), g('A Generic quest for Arthur.', 500, ['5'])
), 'questing', 'Roll 1d6. The PDF gives +2 for a knight and +4 for the Round Table. A failed quest adds an extra roll during Aging Your Knight.'),
'Use the Round Table modifier only if the knight is a member. Confirm how an individual quest qualifies as a failure when the table does not say.');

const genericRows = rows(...[
  [0, 3, 3, 3], [0, 6, 2, 1], [10, 6, 2, 0],
  [25, 5, 2, 0], [50, 4, 3, 0], [75, 3, 4, 0]
].map(([points, skills, traitCount, passions]) => result(
  [points && points + ' Glory', skills + ' Skill checks', traitCount + ' Trait checks', passions && passions + ' Passion check' + (passions > 1 ? 's' : '')].filter(Boolean).join(' · ') + '.',
  [], points ? [glory(points)] : [],
  [[skills, 'Skill'], [traitCount, 'Trait'], [passions, 'Passion']].filter(([count]) => count).map(([count, kind]) => ({ count, kind }))
)));
table(5, { ...roll(6, genericRows, NO_ROLL_MODIFIER, 'Roll 1d6 or let the GM select a result. Confirm the abilities from what happened in the solo.'), alternative: sub(5, 'pick') }, 'Each listed quantity is a shield count for the category shown.', {
  pick: choose('The GM selects a result.', genericRows)
});
table(6, roll(6, rows('A common mistake.', 'An ordinary failure.', 'A comical failure.', a('Pain costs 1 HP.', 'HP', -1),
  result('You are insulted. End the solo after resolving Insulted.', ['13']), result('Roll on the second Fumble tier.', [sub(6, 'second')])
)), 'Resolve any other tables already called for by an earlier result.', {
  second: roll(6, rows(
    result('End the solo in shame.', [], [], [check('Modest')]),
    result('End the solo in shame.', [], [], [check('Pious')]),
    result('End the solo in shame.', [], [], [check('Vengeful')]),
    a('End the solo in shame and lose 3 Honor.', 'Honor', -3),
    result('End the solo in shame.', [], [], [check('Arbitrary')]),
    result('Roll on the third Fumble tier.', [sub(6, 'third')])
  )),
  third: roll(6, rows(
    question('Direct a negative Trait at a suitable target. Tell the GM the roll was {{1d6}}.'),
    question('Disheartened. Apply −3 to the affected Skill with the GM.'), question('Misery costs 1 point from the affected Passion.'),
    agingResult(), a('Lose 1 Honor.', 'Honor', -1),
    result('Resolve Hurt or Stricken as appropriate.', [sub(6, 'hurt-stricken')])
  )),
  'hurt-stricken': select('Which consequence applies?', ['7', '8'])
});
table(7, roll(6, rows(e('Suffer a major wound.'), { ...rolled('A scar costs 1 APP and {{1d6}} HP.', score('HP',0), [], -1), effects:[score('APP',-1)] },
  a('Lose 1 DEX.', 'DEX', -1), a('Lose 1 CON.', 'CON', -1), a('Lose 1 STR.', 'STR', -1), agingResult())));
table(8, roll(6, rows(question('Reduce the affected Passion by 2.'), a('Lose 3 APP.', 'APP', -3),
  question('Select a fitting Trait and set its score to {{3d6}}.', [], [], [check(NO_FIXED_CHECK_ABILITY, 1, 'Confirm whether the shield beside the roll is earned and identify the Trait.')]),
  amountRoll('Suffer insanity for {{1d6}} months.','Months of insanity'),
  result('Lazy, Cruel and Vengeful each rise by 1.', [], ['Lazy', 'Cruel', 'Vengeful'].map((name) => score(name, 1))),
  agingResult())));

const plunderTraits = ['Cruel', 'Selfish', 'Vengeful', 'Worldly'];
table(9, {
  ...roll(6, rows(...Array.from({length: 6}, (_, index) => i('Gain £' + (index + 1) + ' in goods.', 'Goods (£)', index + 1)), ...Array.from({length: 4}, (_, index) => result('Gain £' + (index + 7) + ' in goods and roll on the bonus table.', [sub(9, 'bonus')], [item('Goods (£)', index + 7)]))), 'plunder', 'Roll 1d6 for goods in pounds. If plunder is possible, each selected Trait adds +1 to the roll and earns an experience check.'),
  plunder: plunderTraits
}, NO_TABLE_NOTE, {
  bonus: roll(6, rows(
    result('Gain +1 to all four opposing Traits.', [], ['Merciful', 'Generous', 'Forgiving', 'Pious'].map((name) => score(name, 1))),
    question('Gain +1 to two opposing Traits. Identify both with the GM.'), i('Gain a courser, tack and gear.', 'Courser, tack and gear'),
    i('Gain a palfrey, tack and gear.', 'Palfrey, tack and gear'), endWithLuck(),
    route(27, 'Gain a prisoner. Roll Companion.'), result('Roll twice on this bonus table and keep the modifier.', [sub(9, 'bonus'), sub(9, 'bonus')]),
    amountRoll('Gain an additional {{1d6}}£ in goods.', 'Goods (£)', [], 'Item'),
    moneyRoll('Gain an additional {{1d6}}£ in coins.'),
    rolled('Gain {{2d6}}£ in goods and {{1d6}}£ in coins.', [item('Goods (£)', 0), money(0)])
  ), 'carry', 'Roll in the bonus table with the same plunder modifier.'),
  // Existing saves may still have the separate coin roll queued.
  coins: { ...roll(6, rows(...Array.from({length: 6}, (_, index) => m('Gain £' + (index + 1) + ' in coins.', index + 1)))), retired:true }
});

table(10, suited(
  ranked({ names: ['Devotion','Chaste'], fumble: NO_FUMBLE_FOLLOW_UP, results: [
    generic('Two failures. Follow Flirt.', ['44']), generic('One success. Follow Deed.', ['42']), generic('Two successes. Follow Proposal.', ['43'])
  ], instruction: 'Roll Devotion and Chaste. A fumble leads to Fumble and Dejection. A critical leads to Generic and Proposal.' }),
  test(['Lustful'], [
    result('Follow Generic and Courting.', ['5','41']), generic('Follow Generic and Woo.', ['40']),
    result('Follow Generic and Flirt.', ['5','44'], [], [check('Lustful')]), result('Follow Generic and Affair.', ['5','46'], [], [check('Lustful')])
  ])
), 'For Love, the printed minus sign before a shield leaves the affected check unclear. Record that ruling when it applies.');
const loveCourting = tables[10].variants.Courting;
loveCourting.special = [
  ['Fumble', question('A fumble. Resolve the negative shield with the GM.', ['6','47'])],
  ['Critical', result('A critical success. Follow Generic and Proposal.', ['5','43'], [], [check(NO_FIXED_CHECK_ABILITY)])]
];
loveCourting.rows = loveCourting.rows.map(([label, entry], index) => [label, index === 0 ?
  question(entry.text + ' Resolve the negative shield with the GM.', entry.next) : { ...entry, checks: [check(NO_FIXED_CHECK_ABILITY)] }]);
tables[10].variants['Not courting'].rows = tables[10].variants['Not courting'].rows.map(([label, entry], index) => [label,
  index < 2 ? question(entry.text + ' Resolve the printed negative shield with the GM.', entry.next) : entry]);

table(11, ranked({ names: ['Awareness','Hunting','Recognize'], critical: 10, results: [
  generic('Generic solo after failing to catch the bandits.'), generic('Some bandits escape.'),
  route(19, 'Fight to catch the bandits.'), result('Choose Fight or Hideout.', [sub(11, 'pick')])
]}), NO_TABLE_NOTE, { pick: select('Choose Fight or Hideout.', ['19','20']) });
table(12, ranked({ names: ['Riding','Energetic','First Aid'], critical: 10, fumble: '13', results: [
  a('Stay away and gain 1 Lazy.', 'Lazy', 1), question('Gain a Humble check and +1 in a roll. Confirm which roll.', [], [], [check('Humble')]),
  result('Gain three Skill, two Trait and one Passion check.', [], [], [{kind:'Skill',count:3},{kind:'Trait',count:2},{kind:'Passion',count:1}]),
  gmGeneric('Resolve Generic duties with no Glory from that table.')
]}));
table(13, ranked({ names: ['Honor','Temperate','Valorous'], critical: 10, results: [
  a('The insult is true. Lose 1 Honor.', 'Honor', -1), a('Lose 3 Honor and test Proud.', 'Honor', -3, [sub(13, 'proud')]),
  result('Your integrity earns a check in Honor.', [], [], [check('Honor')]), result('Test Energetic to gain a friend.', [sub(13, 'energetic')])
]}), NO_TABLE_NOTE, {
  proud: gate('Proud', route(38, 'Gain an enemy.'), result('No enemy is gained.')),
  energetic: gate('Energetic', route(35, 'Gain a friend.'), result('No friend is gained.'))
});
table(14, ranked({ names: ['Honest','Loyalty (Lord)','Just'], critical: 10, fumble: NO_FUMBLE_FOLLOW_UP, results: [
  a('Lose 1 Loyalty (Lord).','Loyalty (Lord)',-1), question('Lose 1 point from one of the three listed abilities.'),
  amountRoll('Owe {{1d6}}£ in damages.', 'Damages owed (£)'), g('You are forgiven.', 25)
]}));
const skillShield = (rowsArr, nameStr) => rowsArr.map((entry, index) => index >= 2 ? { ...entry, checks: [...entry.checks, check(nameStr)] } : entry);
const requireWin = (tableId, winId, textStr, onLossEffects = []) => ({ id: String(tableId), context: {
  followOnResult: { wins: ['2','3'], onWin: [String(winId)], onLoss: [], onLossEffects, text: textStr }
} });
const victoryWin = (tableId, winId) => requireWin(tableId, winId, 'Victory requires a win.', [extraAgingRoll]);
table(15, test(['Honor'], skillShield([route(12, 'Chore.'), route(18, 'Garrison.'),
  result('Win a Skirmish to gain Loot.', [requireWin(21, 9, 'Win the Skirmish to gain Loot.')]), route(22, 'Conquest.')], 'Honor')));
table(16, ranked({ names: ['Hospitality','Valorous','Honor'], critical: 10, results: [
  a('Lose 1 Hospitality and resolve Insulted.', 'Hospitality', -1, ['13']), g('Gain 30 Glory and join a hunt.', 30, ['26']),
  g('Gain 50 Glory and join a tournament.', 50, ['25']), generic('Resolve Generic and Good Fortune.', ['34'])
], instruction: 'Roll the listed abilities. The PDF also marks these rolls as Glory. Confirm any Glory beyond the stated awards with the GM.' }));
table(17, ranked({ names: ['Play (Instrument)','Singing','Gaming'], critical: 10, results: [
  generic('You bore the lord.'), route(26, 'Go hunting instead.'), route(16, 'Join as a guest.'), endWithLuck(),
], instruction: 'Roll the listed abilities. The PDF also marks these rolls as Glory. Confirm any Glory beyond the stated awards with the GM.' }));

const allThree = (namesArr, rewardObj, critical = 10, otherObj = result('Continue after the rolls.')) => ranked({
  names: namesArr, fumble: NO_FUMBLE_FOLLOW_UP, critical, results: [otherObj, otherObj, otherObj, rewardObj]
});
function injuryChoice(weaponStr, count) {
  return choose('Choose ' + count + ' ' + weaponStr + ' checks or take the listed injury.', [
    ['Take checks', result('Gain ' + count + ' ' + weaponStr + ' checks.', [], [], [check(NO_FIXED_CHECK_ABILITY, count, 'Identify the weapon ability.')])],
    ['Take injury', rolled('Take {{1d6}} HP injury.', score('HP', 0), [], -1)]
  ]);
}
const failDamage = (textStr, id, stepStr) => result(textStr, [sub(id, stepStr)]);
const everySuccess = (namesArr, effectObj) => ({ ...ranked({names: namesArr, fumble:NO_FUMBLE_FOLLOW_UP, results: namesArr.map(() => result('Record the successful rolls.')).concat(result('Record the successful rolls.'))}), perSuccess: effectObj });

table(18, choose('Resolve three Garrison rolls.', [['Start the three rolls', result('Roll 1d6 three times.', repeated(18, 'roll', 3))]]), 'The folio marks successful abilities with shields and criticals with +10 Glory. Where an additional Glory award is unquantified, use a GM ruling.', {
  roll: roll(6, rows(
    result('Lordly visit. Test Hospitality.', [sub(18, 'visit')]), result('Guard duty. Test Energetic.', [sub(18, 'guard')]),
    result('Administer justice. Test Just.', [sub(18, 'justice')]), result('Attend a feast. Test Courtesy.', [sub(18, 'feast')]),
    result('Foreigners arrive. Test Trusting.', [sub(18, 'foreigners')]), result('Thieves. Test Awareness.', [sub(18, 'thieves')])
  )),
  visit: gate('Hospitality', result('Roll to entertain the company.', [sub(18, 'visit-pass')]), result('Test Proud.', [sub(18, 'proud')])),
  'visit-pass': allThree(['Play (Instrument)','Orate','Courtesy'], route(16, 'All three succeed. Become a Guest.')),
  proud: gate('Proud', route(28, 'You are challenged.'), result('No challenge.')),
  guard: gate('Energetic', route(24, 'Spot trouble on one Patrol roll.', 'Only one patrol roll from this result.'), failDamage('Choose weapon checks or injury.', 18, 'injury')),
  injury: injuryChoice('weapon',3),
  justice: gate('Just', result('Roll Prudent, Forgiving, and Merciful.', [sub(18, 'justice-pass')]), result('Test Honor.', [sub(18, 'justice-fail')])),
  'justice-pass': allThree(['Prudent','Forgiving','Merciful'], route(27, 'All three succeed. Gain a Companion.')),
  'justice-fail': gate('Honor', a('Gain 1 Honor.', 'Honor', 1), { ...amountRoll('Honor fails. Ask the GM what the {{1d6}}£ represents.', 'Unspecified amount (£)'), ruling:true }),
  feast: gate('Courtesy', result('Test Modest and Lustful.', [sub(18, 'modest'), sub(18, 'lustful')]), result('Test Indulgent.', [sub(18, 'indulgent')])),
  modest: gate('Modest', route(26, 'Join the Hunt.'), result('You do not join the Hunt.')),
  lustful: gate('Lustful', route(44, 'Flirt.'), result('You do not Flirt.')),
  indulgent: gate('Indulgent', route(13, 'You are insulted.'), result('No insult.')),
  foreigners: gate('Trusting', question('Gain {{2d6}} Suspicious directed against the foreigners. Fight; a loss sends you to Loss.', [{id:'19',context:{followOnResult:{wins:['2','3'],onWin:[],onLoss:['14']}}}]),
    g('Gain 20 Glory and resolve Bandits.', 20, ['11'])),
  thieves: gate('Awareness', result('Test Honor.', [sub(18, 'thieves-honor')]), result('Test Energetic and Lazy.', [sub(18, 'thieves-active'), sub(18, 'thieves-lazy')])),
  'thieves-honor': gate('Honor', a('Gain 1 Honor.', 'Honor', 1), route(9, 'Resolve Loot.')),
  'thieves-active': gate('Energetic', route(11, 'Resolve Bandits.'), result('No pursuit.')),
  'thieves-lazy': gate('Lazy', route(14, 'Resolve Loss.'), result('Avoid Loss.'))
});
table(19, ranked({ names:['Valorous','Weapon','Riding'], critical:10, results:[
  failDamage('Lose the fight. Choose five weapon checks or injury.', 19, 'lose'),
  failDamage('Draw. Choose three weapon checks or injury.', 19, 'draw'),
  { ...amountRoll('Win, gain 25 Glory and {{1d6}} goods.', 'Goods', [], 'Item'), effects:[glory(25)] },
  g('Victory. Gain 50 Glory and Loot.', 50, ['9'])
]}), NO_TABLE_NOTE, {lose:injuryChoice('weapon',5), draw:injuryChoice('weapon',3)});
table(20, ranked({ names:['Prudent','Valorous','Siege'], critical:50, results:[
  result('Choose Hurt or lose 1 Honor.', [sub(20, 'hurt')]), failDamage('Fail. Choose three weapon checks or 1d6 HP injury.', 20, 'injury'),
  { ...rolled('Win. Gain 50 Glory, three experience checks, {{1d6}} HP injury and Loot.', score('HP',0), ['9'], -1), effects:[glory(50)], checks:[check(NO_FIXED_CHECK_ABILITY,3)] },
  { ...rolled('Win. Gain 75 Glory, six experience checks, {{1d6}} HP injury and a choice of Loot or Luck.', score('HP',0), [sub(20,'reward')], -1), effects:[glory(75)], checks:[check(NO_FIXED_CHECK_ABILITY,6)] }
]}), NO_TABLE_NOTE, {
  hurt: choose('Choose a consequence.', [['Hurt', route(7,'Resolve Hurt.')],['Lose Honor',a('Lose 1 Honor.','Honor',-1)]]),
  injury: injuryChoice('weapon',3), reward: choose('Choose Loot or Luck.', [['Loot', route(9, 'Continue to Loot.')], ['Luck', endWithLuck()]])
});
table(21, ranked({ names:['Lance/Spear','Valorous','Battle'], critical:25, results:[
  rel('You are taken prisoner.'), failDamage('Fail. Choose three weapon checks or 1d6 HP injury.',21,'injury'),
  { ...rolled('Win. Gain 30 Glory, {{1d6}} HP injury and four checks.', score('HP',0), [], -1),effects:[glory(30)],checks:[check(NO_FIXED_CHECK_ABILITY,4)] },
  { ...rolled('Win. Gain 50 Glory, {{1d6}} HP injury and six checks. Choose Companion or Luck.', score('HP',0),[sub(21,'reward')], -1),effects:[glory(50)],checks:[check(NO_FIXED_CHECK_ABILITY,6)] }
]}), NO_TABLE_NOTE, {injury:injuryChoice('weapon',3),reward:choose('Choose Companion or Luck.', [['Companion', route(27, 'Continue to Companion.')], ['Luck', endWithLuck()]])});
table(22, test(['Loyalty (Lord)'], [
  route(12,'Chore.'), result('Win a Fight to gain Luck.', [sub(19, undefined, { followOnResult:{
    wins:['2','3'], onWin:[], onLoss:[], onWinHandoff:luckHandoff
  } })]),
  result('Win a Skirmish to gain Loot.', [requireWin(21,9,'Win the Skirmish to gain Loot.')]),
  result('Win at a Hideout to gain a manor.', [requireWin(20,'manor','Win at the Hideout to gain a manor.')])
]));
table(23, ranked({names:['Loyalty (Lord)','Valorous','Honor'],critical:25,fumble:NO_FUMBLE_FOLLOW_UP,results:[
  route(12,'Chore.'),route(18,'Garrison.'),result('Choose Fight or Skirmish.',[sub(23,'fight')]),result('Choose Conquest or Patrol.',[sub(23,'conquest')])
]}), NO_TABLE_NOTE, {fight:select('Choose Fight or Skirmish.',['19','21']),conquest:select('Choose Conquest or Patrol.',['22','24'])});
table(24, choose('Resolve three Patrol rolls unless the prior result specifically calls for one.', [
  ['Start Patrol',result('Roll 1d6 three times.',repeated(24,'roll',3))]
]), 'Each success marked by the common header earns its ability shield. A critical earns the stated +10 Glory.', {
  roll:roll(6,rows(
    result('Visit a manor. Test Temperate.',[sub(24,'manor')]),result('What is that? Test Awareness.',[sub(24,'aware')]),
    result('Find spoor. Test Hunting.',[sub(24,'spoor')]),result('Barbarians. Test Prudent.',[sub(24,'barbarians')]),
    result('Talk to an old woman. Test Faerie Lore.',[sub(24,'faerie')]),result('Enemies. Test Battle.',[sub(24,'enemies')])
  )),
  manor:gate('Temperate',result('Test Honor, Valorous and Humble.',[sub(24,'manor-pass')]),result('Test Selfish and Suspicious.',[sub(24,'selfish'),sub(24,'suspicious')])),
  'manor-pass':allThree(['Honor','Valorous','Humble'],route(35,'All three succeed. Gain a Friend.')),
  selfish:gate('Selfish',route(13,'Resolve Insulted.'),result('No insult.')),
  suspicious:gate('Suspicious',route(38,'Resolve Enemy.'),result('No enemy gained.')),
  aware:gate('Awareness',result('Choose Bandits or Hideout.',[sub(24,'bandits')]),result('Test Energetic.',[sub(24,'energetic')])),
  bandits:select('Choose Bandits or Hideout.',['11','20']),
  energetic:gate('Energetic',result('Fight. A loss leads to Loss.',[{id:'19',context:{followOnResult:{wins:['2','3'],onWin:[],onLoss:['14']}}}]),route(14,'Resolve Loss.')),
  spoor:gate('Hunting',result('Test Riding, Spear or Bow, and Awareness.',[sub(24,'spoor-pass')]),result('Test Valorous.',[sub(24,'spoor-fail')])),
  'spoor-pass':everySuccess(['Riding','Spear/Bow','Awareness'],item('Goods (£)',1)),
  'spoor-fail':gate('Valorous',rolled('Take {{1d6}} HP injury.', score('HP',0), [], -1),route(14,'Resolve Loss.')),
  barbarians:gate('Prudent',route(19,'Fight.'),result('Win a Skirmish to gain Loot.',[requireWin(21,9,'Win the Skirmish to gain Loot.')])),
  faerie:gate('Faerie Lore',result('Test Merciful.',[sub(24,'mercy')]),result('Test Pious and Generous.',[sub(24,'piety')])),
  mercy:gate('Merciful',route(34,'Good Fortune.'),route(9,'Loot.')),
  piety:ranked({names:['Pious','Generous'],critical:10,fumble:NO_FUMBLE_FOLLOW_UP,results:[route(39,'Both fail. Resolve Bad Fortune.'),result('Avoid Bad Fortune.'),result('Avoid Bad Fortune.')]}),
  enemies:gate('Battle',result('Win a Skirmish to gain Loot.',[requireWin(21,9,'Win to gain Loot.')]),result('Test Valorous.',[sub(24,'enemy-fail')])),
  'enemy-fail':gate('Valorous',result('Resolve Skirmish. A loss leads to Loss.',[{id:'21',context:{followOnResult:{wins:['2','3'],onWin:[],onLoss:['14']}}}]),route(14,'Resolve Loss.'))
});
for (const id of [18,24]) {
  for (const [key, step] of Object.entries(tables[id].steps)) {
    if (step.type !== 'ability') continue;
    tables[id].steps[key] = { ...step, rows: step.rows.map(([outcome, entry], index) => [
      outcome, index < 2 ? entry : { ...entry, checks: [...entry.checks, check(step.abilities[0])], effects: [...entry.effects, ...(index === 3 ? [glory(10)] : [])] }
    ]) };
  }
}

table(25, choose('Will you enter the small tournament?', [
  ['Enter',result('Roll Valorous, Riding and Tourney.',[sub(25,'entry')])],['Sit out',route(5,'Resolve Generic.')]
]), NO_TABLE_NOTE, {
  entry:ranked({names:['Valorous','Riding','Tourney'],critical:30,results:[
    route(13,'Leave insulted.'),m('Pay £1 to enter the Tilt.',-1,[sub(25,'tilt')]),
    m('Pay £1 to enter the Tilt with +3.',-1,[sub(25,'tilt',{modifier:3})]),
    result('Choose Tilt at +3, Melee, or both.',[sub(25,'choice')])
  ]}),
  choice:choose('Choose a tournament contest.', [
    ['Tilt at +3', result('Enter the Tilt with +3.',[sub(25,'tilt',{modifier:3})])],['Melee',result('Enter the Melee.',[sub(25,'melee')])],
    ['Both',result('Enter the Tilt with +3, then the Melee.',[sub(25,'tilt',{modifier:3}),sub(25,'melee')])]
  ]),
  tilt:test(['Lance'],[route(6,'You lose. Resolve Fumble.'),result('You lose.'),question('Gain Glory as ruled by the GM and roll again at +3.',[sub(25,'tilt',{modifier:3})]),
    {...amountRoll('Win the day. Gain 100 Glory and {{3d6}} goods.','Goods',[],'Item'),effects:[glory(100)]}
  ],'Enter the GM’s 1d6+ difficulty as a negative modifier. Apply any stated +3 bonus.'),
  melee:ranked({names:['Weapon','Long','Short'],fumble:NO_FUMBLE_FOLLOW_UP,results:[
    question('Resolve Hurt and settle the horse, armor and ransom stakes with the GM.',['7']),
    rolled('Take a {{2d6}} HP wound.', score('HP',0), [], -1),g('A knight yields. Gain 25 Glory and Loot.',25,['9']),
    result('Take a prisoner of equal rank. Gain 50 Glory.',[],[glory(50),relation('Prisoner of equal rank')])
  ],instruction:'A critical also leads to Loot. Any fumble uses row 0.',}),
});
tables[25].steps.melee.special = [['Fumble', tables[25].steps.melee.rows[0][1]]];
tables[25].steps.melee.criticalNext = '9';
table(26, ranked({names:['Hunting','Riding','Spear/Bow'],critical:10,results:[
  route(36,'You are left behind. Resolve Relations.'),g('Assist on the hunt. Gain 5 Glory.',5,[],[check(NO_FIXED_CHECK_ABILITY,1,'Choose Awareness or Compose.')]),
  result('Gain £1 in goods and 10 Glory.',[],[item('Goods (£)',1),glory(10)],[check(NO_FIXED_CHECK_ABILITY,1,'Choose Awareness or First Aid.'),check('Horn')]),
  {...amountRoll('You excel. Gain 25 Glory, {{1d6}}£ in goods and an invitation to hunt with the lords.','Goods (£)',[sub(26,'falconry')],'Item'),effects:[glory(25)]}
]}), NO_TABLE_NOTE, {falconry:test(['Falconry'],[result('Resolve Fumble and Insulted.',['6','13']),generic('Attend a Generic feast.'),g('Attend a Generic feast. Gain 50 Glory.',50,['5']),generic('Attend a Generic feast and resolve Good Fortune.',['34'])])});

table(27, roll(6,[['1–3',rel('Gain a named servant.')],['4–5',rel('Gain a named burgher.')],['6',result('Roll the second Companion tier.',[sub(27,'second')])]]), NO_TABLE_NOTE, {
  second:roll(6,rows(...['generic warrior','generic lackey','generic squire','named concubine','generic sergeant'].map((entry) => rel('Gain a ' + entry + '.')),result('Roll the third Companion tier.',[sub(27,'third')]))),
  third:roll(6,rows(...['named warrior','named lackey','named squire','named sergeant','mercenary knight'].map((entry) => rel('Gain a ' + entry + '.')),rel('A knight swears allegiance.')))
});
table(28,roll(6,[
  ['1–2',{ ...result('The opponent’s weapon skill is your score minus 5.',[sub(28,'terms')]), challengeModifier:-5 }],
  ['3–5',{ ...result('The opponent’s weapon skill is your score minus 2.',[sub(28,'terms')]), challengeModifier:-2 }],
  ['6',amountRoll('The opponent’s weapon skill is your score plus {{1d6}}.','Challenge skill modifier',[sub(28,'terms')])]
],NO_ROLL_MODIFIER,'Roll the opponent’s skill modifier.'),'The opponent uses your weapon skill score plus the rolled modifier. Use any wager set by the originating table. The GM settles rolled wagers and adjudicates injuries.',{
  terms:roll(6,rows(...[
    'On foot to a knee or first blood.','On foot to first blood.','Unhorsed with blunt arms.',
    'Unhorsed with sharp arms.','On horseback to first blood.','To the death with open choice of arms.'
  ].map((entry) => result(entry,[sub(28,'wager')]))),NO_ROLL_MODIFIER,'Roll for terms.'),
  wager:roll(6,rows(...[
    'Pride.','Justice.','Choose armor or horse.','Justice and armor.','Armor and horse.','Horse, arms and justice.'
  ].map((entry) => result(entry,[sub(28,'outcome')]))),NO_ROLL_MODIFIER,'Roll for wager.'),
  outcome: {
    type:'opposed',
    instruction:'Roll for outcome. Choose your weapon skill.',
    rows:[
      ['Won',result('You win the challenge. Settle the wager and any injuries with the GM.')],
      ['Lost',result('You lose the challenge. Settle the wager and any injuries with the GM.')],
      ['Draw',result('Both sides roll again.')]
    ],
    legacyOther:result('The challenge is settled another way.')
  }
});
const questGlory = sub(29,'reward');
table(29,ranked({names:['Valorous','Honor','Just','Lance','Sword','Riding'],critical:10,results:[
  result('Resolve Hurt and Stricken.',['7','8']),route(8,'Resolve Stricken.'),route(7,'Resolve Hurt.'),agingResult('The quest fails.'),
  rel('Become a knight errant (£0).',[questGlory]),rel('Become a household knight (£3).',[questGlory]),rel('Become a knight (£6).',[questGlory])
]}),NO_TABLE_NOTE,{reward:manual('A successful quest awards 1d6+ × 100 Glory. Ask the GM how to roll and record the award.')});
table(31,ranked({names:['Energetic','Generous','Just','Merciful','Modest','Valorous'],critical:10,results:[
  a('Resolve Stricken. Lose 2 Honor.','Honor',-2,['8']),a('Resolve Hurt. Lose 1 Honor.','Honor',-1,['7']),
  agingResult('The quest fails.'),agingResult('The quest fails.'),
  rel('A Friend helps you.',['35',questGlory]),{ ...rolled('Gain 1 Honor and {{1d6 × 100}} Glory. ' + luckHandoff, glory(0)), effects:[score('Honor',1)] },
  a('Gain 2 Honor and Good Fortune.','Honor',2,['34',questGlory])
]}));
table(32,choose('Win Fight, Skirmish and Hideout in order. A loss ends the quest.',[
  ['Begin the quest',result('First, win a Fight.',[victoryWin(19,'victory-skirmish')])]
]));

const courtingDeed = choose('You are already courting. Continue to Deed.', [['Continue to Deed',route(42,'Resolve Deed.')]]);
table(40,suited(courtingDeed,ranked({names:['Loyalty (Lord)','Honor','Courtesy'],critical:25,results:[
  route(38,'Your presumption gains you an enemy.'),
  question('Your lord asks if you wish to marry a commoner. Confirm how the 1d3£ applies.'),
  result('Win a challenge from her brother to begin Courting.',[{id:'28',context:{followOnResult:{wins:['Won'],onWin:['41'],onLoss:[]}}}]),
  route(41,'You are found worthy to begin Courting.')
]})));
table(41,suited(courtingDeed,roll(20,[
  ['1','Named commoner.'],['2–3','Lower status.'],['4–6','Named, lower status.'],['7–10','Same status.'],
  ['11–14','Named, same status.'],['15–17','Higher status.'],['18–19','Named, higher status.'],['20','Named lady.']
].map(([key,entry])=>[key,result(entry,[sub(41,'flirting')],[relation('Courtship: '+entry)])]),NO_ROLL_MODIFIER,'Roll status the first time. Additional courtships are a GM choice.')),
NO_TABLE_NOTE,{
  flirting:{ ...test(['Flirting'],[
    rel('You are rejected outright.'),result('You may continue.',[sub(41,'continue')]),
    result('You may continue with +5.',[sub(41,'continue',{modifier:5})]),
    result('You may continue with +10.',[sub(41,'continue',{modifier:10})])
  ],'Enter your Appearance. Add +1 per 1,000 Glory in Modifier.'), appearanceModifier:true },
  continue:choose('Will you continue the courtship?',[
    ['Continue', result('Continue with Flirting.',[sub(41,'romance',{carryModifier:true})])],
    ['Stop',rel('You end the courtship.')]
  ]),
  romance:{ ...test(['Flirting'],[result('Fumble and Dejection.',['6','47']),amountRoll('Gain {{3d6}} Devotion.','Devotion',[],'Ability'),
    rolled('Gain mutual Devotion at {{2d6+6}}.', score('Devotion',0)),
    rolled('Gain mutual Devotion at {{2d6+6}}, then test Chaste.', score('Devotion',0),[sub(41,'chaste')])
  ],'Enter your Appearance. In Modifier, add +1 per 1,000 Glory to any previous bonus.'), appearanceModifier:true },
  chaste:test(['Chaste'],[result('Gain 1 Lustful and marry without a dowry.',[],[score('Lustful',1),relation('Marriage without dowry')]),
    question('Gain a Jealous directed Trait.'),route(43,'Make a Proposal.'),rel('Love at first sight. You marry this year.')])
});
const deedOutcome = (id) => ({id:String(id),context:{followOnResult:{wins:['Won','Critical','Succeeded'],onWin:['43'],onLoss:['47'],ask:true}}});
table(42,roll(6,[
  ['1',result('Win a Tournament.',[deedOutcome(25)])],['2',result('Win a Challenge.',[deedOutcome(28)])],
  ['3–4',result('Choose three abilities and pass them all.',[sub(42,'abilities')])],
  ['5',result('Test Devotion, or use the ability option above.',[sub(42,'option')])],
  ['6',result('Give a gift worth 1d6£.',[sub(42,'gift')])]
]),NO_TABLE_NOTE,{
  abilities:ranked({names:['Flirting','Dancing','Orate','Play (Instrument)','Singing','Compose'],allow:3,fumble:NO_FUMBLE_FOLLOW_UP,results:[
    route(47,'The deed fails.'),route(47,'The deed fails.'),route(47,'The deed fails.'),route(43,'The deed succeeds. Make a Proposal.')
  ]}),
  option:choose('Choose the test.',[['Devotion',result('Test Devotion.',[sub(42,'devotion')])],['Three abilities',result('Choose three abilities.',[sub(42,'abilities')])]]),
  devotion:gate('Devotion',route(43,'The deed succeeds.'),route(47,'The deed fails.')),
  gift:choose('Will you give the gift?',[
    ['Give the gift',moneyRoll('Pay {{1d6}}£ for the gift and proceed to Proposal.', -1,['43'])],['Decline',route(47,'The deed fails.')]
  ])
});
table(43,ranked({names:['Devotion','Honor','Flirting'],critical:25,results:[
  rel('The proposal is rejected. She marries someone else.'),question('You may try again. Existing Devotion gains +1.'),
  question('Her family accepts. Remove any Devotion.'),question('She happily accepts. Convert any Devotion to Love.')
]}));
const flirtPool = (isMarried) => ranked({names:isMarried ? ['Flirting','App','Dance/Play/Sing'] : ['Flirting','App','Dancing'],
  critical:10,fumble:'13',results:isMarried ? [
    question('The printed result includes +1 Lustful and a sexual assault. Ask the GM whether to use this result.',[sub(44,'honor')],[score('Lustful',1)]),
    route(49,'Resolve Bastard.'),route(46,'Resolve Affair.'),
    amountRoll('A rich widow seeks your attention for {{1d6}} years.','Years of attention from the widow',[],'Relationship')
  ] : [
    route(13,'A rival insults you.'),rolled('You have {{1d3}} children in the village.', record('Relationship','Children in the village',0)),
    route(49,'Resolve Bastard.'),result('Roll 1d6 to determine the next table.',[sub(44,'follow')])
  ]
});
table(44,status(flirtPool(true),flirtPool(false)),NO_TABLE_NOTE,{
  honor:gate('Honor',result('No challenge.'),route(28,'You are challenged.')),
  follow:roll(6,[['1–3',route(46,'Affair.')],['4–5',route(40,'Woo.')],['6',route(41,'Court a rich widow.')]])
});
table(45,choose('Do you already have Love (Wife)?',[
  ['Yes, roll Love (Wife)',result('Test Love (Wife).',[sub(45,'love')])],
  ['No, gain Love (Wife)',question('Gain Love (Wife). Ask the GM for its starting value.',[],[relation('Gain Love (Wife)')])]
]),NO_TABLE_NOTE,{
  love:test(['Love (Wife)'],[e('Your spouse gains 1 APP.'),rel('A healthy pregnancy.'),
    result('Gain a Love (Wife) check and resolve her feelings.',[sub(45,'mutual')],[],[check('Love (Wife)')]),
    a('Gain 1 Love (Wife), then resolve Bliss.','Love (Wife)',1,['48'])
  ]),
  mutual:choose('Does she already love you?',[
    ['Yes',question('Her Love increases by 1 and she gets {{1d6}} skill points.')],['No',rel('She now loves you.')]
  ])
});
const affairPool = (isMarried) => ranked({names:['Intrigue','Deceitful','Prudent'],failPenalty:true,results:isMarried ? [
  route(38,'You are caught. A former ally becomes your enemy.'),result('You are caught. Resolve Tragedy and Loss.',['51','14']),
  result('A discreet affair with a lady brings 500 Glory.',[],[glory(500),relation('Discreet affair with a lady')]),
  endWithLuck('Become the paramour of a high lady. Gain 1,000 Glory.', [glory(1000),relation('Paramour of a high lady')])
] : [
  result('You are caught and challenged by an enemy. She takes poison. Lose 1 Honor and Hospitality.',['28','38'],[score('Honor',-1),score('Hospitality',-1),relation('She takes poison')]),
  route(28,'You are challenged.'),
  result('She bears a child who resembles you. Gain 250 Glory.',[],[glory(250),relation('Child born of an affair')]),
  result('Become a high lady’s paramour. Gain 500 Glory.', [], [glory(500), relation('Paramour of a high lady'),
    record(AFFAIR_FOLLOW_UP, 'Roll for the affair in Family during Winter Phase.')])
]});
table(46,status(affairPool(true),affairPool(false)),'Failure is marked with a negative shield. Ask the GM how to record it. Roll for any yearly follow-up in Family.');
table(47,ranked({names:['Devotion','Chaste','Modest'],critical:10,results:[
  question('Gain 1 Lustful and Proud, lose any Devotion, and gain Hate (Her Family).',[],[score('Lustful',1),score('Proud',1),relation('Hate (Her Family)')]),
  result('Forget her. A failed Chaste roll leads to Bastard and a failed Modest roll to Enemy.'),
  question('You intend to return. Gain {{3d6}} Devotion or add 2 to your existing Devotion.'),question('Fall in love and gain a Passion for her.')
]}));
tables[47].afterFailures = {Chaste:'49',Modest:'38'};
table(48,roll(6,rows(
  result('Test Flirting.',[sub(48,'romance')]),question('Both partners gain 3 Chaste to a maximum of 18. Ask the GM to apply the cap.'),
  amountRoll('Your spouse gains {{1d6}} APP.','Spouse’s APP'),i('Gain five free servants.','Free servant',5),
  g('Inspire a song.',250),rel('Your last child is blessed.'),amountRoll('Your spouse gains {{2d6}} skill points.','Spouse’s skill points'),
  result('The heir receives Good Fortune.', [sub(34,undefined,{beneficiary:'Heir',instruction:'Use the heir’s status and ability scores.'})]),
  i('Gain three family rerolls.','Family reroll',3),result('Test Love (Wife).',[sub(48,'love')])
),'bliss','Roll 1d6 and apply +2 for Love or +4 for mutual Love.'),NO_TABLE_NOTE,{
  romance:test(['Flirting'],[rel('She arranges a concubine for you.'),question('Gain Love for her or add 1 to it.'),question('She gains Love for you or adds 1 to it.'),question('Both gain Love or add 1 to it.')]),
  love:test(['Love (Wife)'],[rel('Your spouse gains 1 fertility.'),amountRoll('An investment of {{1d6}}£.','Investment (£)'),
    e('No child health rolls for three years.'),e('Young again. No aging or frailty rolls for three years.')])
});
const bastardResult = (isMarried) => ranked({names:['Honest','Just','Love (Family)'],fumble:NO_FUMBLE_FOLLOW_UP,failPenalty:true,results:[
  rel('A child is born.',isMarried ? ['51'] : ['14']),
  rel('You refuse the child. Gain an enemy in 20 years.'),
  rel('You recognize the child and take them into your care.'),
  isMarried ? result('A child and concubine enter your household. Gain 250 Glory. Resolve Loss and Enemy.',['14','38'],[glory(250),relation('Child and concubine')]) :
    rel('A child is born and you marry the child’s mother.')
]});
table(49,status(bastardResult(true),bastardResult(false)),'Failure is marked with a negative shield. Ask the GM how to record it.');
table(50,ranked({names:['Chaste','Trusting','Forgiving'],fumble:NO_FUMBLE_FOLLOW_UP,results:[
  rel('In a jealous rage you kill your spouse.'),rel('You believe the rumor and divorce.'),
  result('You doubt the rumor. Gain a Love (Family) check.',[],[],[check('Love (Family)')]),
  a('Defend your spouse in a Challenge and gain 1 Love (Family).','Love (Family)',1,['28'])
]}),'The table lists three rolls and four results without a scoring key.');
table(51,roll(6,rows(
  rel('She becomes a nun. Each year a natural 20 on 1d20 means she dies. You remain married until then.'),
  route(50,'Rumors of a lover.'),{...rolled('She takes poison and dies. Gain {{1d3}} enemies from her kin.', record('Relationship','Enemies among her kin',0)),repeat:'38',effects:[relation('Spouse dies')]},
  rel('Her love becomes hate.'),rel('She runs away.'),route(52,'Divorce.')
)));
table(52,manual('The liege or church grants the divorce. Work out the details and changes to Passions with the GM.',[
  ['Record divorce',rel('Your spouse is granted a divorce.')]
]));

function external(idStr,titleStr,instructionStr,page) {
  tables[idStr] = {id:idStr,title:titleStr,page,external:true,...manual(instructionStr),steps:{}};
}
function helper(idStr, titleStr, stepObj, page = 2) {
  const sourceId = idStr.startsWith('victory') ? '32' : idStr === 'manor' ? '22' : '42';
  tables[idStr] = {id:idStr,title:titleStr,page,sourceId,helper:true,...stepObj,steps:{}};
}
// Old campaign records can still contain this chapter from Good Fortune.
tables.kin = { id:'kin', title:'Kin events', sourceId:'34', helper:true, retired:true, steps:{},
  ...manual('Ask the GM for the three possibilities and record the chosen one.') };
// Old campaign records can still contain this chapter from Vassal Duty.
tables['kin-survival'] = { id:'kin-survival', title:'Kin survival', sourceId:'1', helper:true, retired:true, steps:{},
  ...manual('The folio refers to a kin survival roll without a table. Ask the GM to resolve it.') };

// Existing saves may still contain the former manual aging chapter.
tables.age = { id:'age', title:'Aging roll', helper:true, retired:true, steps:{},
  ...manual('Ask the GM to resolve the previously recorded aging roll and record the changes.') };
// Existing saves may still contain the former manual Luck chapter.
tables.luck = { id:'luck', title:'Luck', helper:true, retired:true, steps:{},
  ...manual('Ask the GM to resolve Luck and record what happened.') };
// Existing saves may still contain this chapter from Affair.
tables['affair-year'] = { id:'affair-year', title:'Yearly affair follow-up', sourceId:'46', helper:true, retired:true, steps:{},
  ...manual('Record any outstanding details here. Make the yearly affair roll in Family during Winter Phase.') };

helper('manor','Conquest · Manor',choose('Record the reward for winning at the Hideout.',[['Record manor',i('Receive a manor.','Manor')]]));
helper('victory-skirmish','Victory · Skirmish',choose('Next, win a Skirmish.',[
  ['Continue',result('Resolve Skirmish.',[victoryWin(21,'victory-hideout')])]
]));
helper('victory-hideout','Victory · Hideout',choose('Finally, win at a Hideout.',[
  ['Continue',result('Resolve Hideout.',[victoryWin(20,'victory-reward')])]
]));
helper('victory-reward','Victory · Glory',manual('The quest is won. Award 2d6+ × 100 Glory. Ask the GM how the trailing plus works and record the award.'));
helper('deed-judge','Deed · Outcome',choose('Did you complete the deed?',[
  ['Successful',route(43,'Make a Proposal.')],['Failed',route(47,'Resolve Dejection.')]
]));


// Campaign rulings for notation that the folio leaves undefined.
function replaceRow(stepObj, index, entryObj) { stepObj.rows[index][1] = entryObj; }
replaceRow(tables[25].steps.entry,1,m('Pay £1 to enter the Tilt.',-1,[sub(25,'difficulty')]));
replaceRow(tables[25].steps.entry,2,m('Pay £1 to enter the Tilt with +3.',-1,[sub(25,'difficulty',{modifier:3})]));
replaceRow(tables[25].steps.choice,0,result('Enter the Tilt with +3.',[sub(25,'difficulty',{modifier:3})]));
replaceRow(tables[25].steps.choice,2,result('Enter the Tilt with +3, then the Melee.',[sub(25,'difficulty',{modifier:3}),sub(25,'melee')]));
tables[25].steps.difficulty = roll(6,rows(...Array.from({length:6},(_,index)=>result('Tilt difficulty: −' + (index + 1) + '.', [sub(25,'tilt',{difficulty:index + 1})]))),NO_ROLL_MODIFIER,'Roll 1d6 for the Tilt difficulty.');
tables[25].steps.tilt.instruction = 'Roll Lance against the recorded difficulty. Apply the stated +3 bonus when applicable.';
tables[29].steps.reward = choose('Roll 1d6 × 100 Glory for succeeding at the quest.',[['Roll quest Glory',rolled('Gain {{1d6 × 100}} Glory for the successful quest.',glory(0))]]);
tables['victory-reward'] = {...tables['victory-reward'],...choose('Roll 2d6 × 100 Glory for succeeding at the quest.',[['Roll quest Glory',rolled('Gain {{2d6 × 100}} Glory for the successful quest.', glory(0))]])};
tables[34].steps.hospitality.rows[3][1].repeat = '27';
tables[40].variants['Not courting'].rows[1][1] = {
  ...rolled('Your lord asks whether you wish to marry a commoner. Ask the GM how the {{1d3}}£ applies.', record('Event','Commoner marriage amount (£)',0)),ruling:true
};

for (const id of ['29','31','32']) {
  const original = tables[id];
  tables[id] = {
    ...original,
    ...choose('Choose the quest or play Adventure instead.', [
      ['Undertake the quest', result('Continue with the quest.', [sub(id,'quest')])],
      ['Adventure instead', route(3,'Continue to Adventure.')]
    ]),
    steps: { ...original.steps, quest: original }
  };
}
for (const tableObj of Object.values(tables)) {
  for (const stepObj of [tableObj, ...Object.values(tableObj.steps)]) {
    for (const variantObj of [stepObj, ...Object.values(stepObj.variants || {})]) {
      for (const name of variantObj.abilities || []) canonicalNames.set(name.toLowerCase(), name);
    }
  }
}
