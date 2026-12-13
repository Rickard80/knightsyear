import assert from 'node:assert/strict';
import test from 'node:test';
import { webcrypto } from 'node:crypto';
import { abilityRoll, appearanceModifier, beginYear, blankRecord, challengeSetup, createKnight, nextCursor, preview, records,
  resolveChapter, rollChallenge, setScore, totals, withOutcomeDice, yearIsFinished } from '../js/domain/playbook.mjs';
import { discordMessages } from '../js/components/play/discord-messages.mjs';
import { eventResultMarkup } from '../js/components/common/event-result.mjs';
import { importKnightRecord, knightExportFilename, loadRecord, saveRecord, storageKey } from '../js/platform/record-storage.mjs';
import { tables } from '../js/domain/tables.mjs';
import { folioOrnament } from '../js/components/common/markup.mjs';
import { referenceView } from '../js/components/table-index/table-index-view.mjs';
import { phaseLayout, guideStepMarkup } from '../js/components/play/phase-views.mjs';
import { phaseReference } from '../js/components/reference/winter-reference.mjs';
import { agingBirthLabel } from '../js/components/play/phase-roll-views.mjs';
import { eventRecap, yearRecap } from '../js/components/play/event-views.mjs';
import { knightSheet } from '../js/components/knight-sheet/knight-sheet-view.mjs';
import { setupView } from '../js/components/common/setup-view.mjs';
import { currentPhaseStep, followingPhaseStep, phaseEntry, phaseProgress, phaseSteps, savePhaseEntry, selectPhaseStep, stepById } from '../js/domain/winter-phase.mjs';
import { householdSkills } from '../js/domain/household-skills.mjs';
import { ageInYear } from '../js/domain/phase-changes.mjs';
import { experienceChecks, householdFields, isPhaseRollPending, phaseRollResults, rollFields, rollPhase,
  saveHouseholdFields, saveRollFields } from '../js/domain/phase-rolls.mjs';
import { applyChapterAction } from '../js/controllers/chapter-actions.mjs';
import { addCustomAbility, updateIdentity, updatePendingCheck } from '../js/controllers/knight-actions.mjs';
import { saveAgingScores, updatePhaseRollField } from '../js/controllers/phase-actions.mjs';

globalThis.crypto ??= webcrypto;

function campaign(modeStr = 'yearly') {
  const record = blankRecord();
  record.knight = createKnight({ firstName:'Gawain', title:'Sir', status:'Knight' });
  const year = beginYear(record, 485, modeStr);
  function resolve(groupIndex, index, submissionObj, resolutionObj = {}) {
    return resolveChapter({
      group:year.groups[groupIndex], index, knight:record.knight, submission:submissionObj, resolution:resolutionObj
    });
  }
  return { record, year, resolve };
}

test('a saved surname carries forward to the first name field with the campaign intact', () => {
  const { record } = campaign();
  const { firstName, ...legacyKnight } = record.knight;
  legacyKnight.surname = firstName;
  const expected = JSON.parse(JSON.stringify(record));
  const storage = new Map([[storageKey, JSON.stringify({ ...record, knight:legacyKnight })]]);
  const adapter = { getItem:(key) => storage.get(key), setItem:(key, value) => storage.set(key, value) };

  const loaded = loadRecord(adapter);
  assert.deepEqual(loaded, expected);
  saveRecord(adapter, loaded);
  assert.deepEqual(JSON.parse(storage.get(storageKey)), expected);
});

test('knight backups retain the full campaign and use the latest year in the filename', () => {
  const { record, resolve } = campaign();
  record.knight.firstName = 'Yvain / du Lion';
  setScore(record,'APP',15);
  resolve(0,0,{faces:[13]});
  beginYear(record,490,'missed');
  beginYear(record,485,'yearly');
  assert.equal(knightExportFilename(record,new Date(2026,0,9)),'Sir-Yvain-du-Lion-490-260109.json');
  assert.deepEqual(importKnightRecord(JSON.stringify(record)),JSON.parse(JSON.stringify(record)));
  assert.throws(() => importKnightRecord('{'),/valid JSON/);
  assert.throws(() => importKnightRecord(JSON.stringify(blankRecord())),/exported/);
  const newRecord = { ...blankRecord(), knight:record.knight };
  assert.equal(knightExportFilename(newRecord,new Date(2026,0,9)),'Sir-Yvain-du-Lion-no-year-260109.json');
  assert.match(knightSheet(record),/data-action="import-knight".*data-action="delete-knight".*data-action="export-knight"/);
  assert.match(setupView(blankRecord()),/class="button secondary" data-action="import-knight">Import knight<\/button>\s*<button type="submit" class="button">Create knight/);
});

test('knight backups reject incomplete saved events and keep legacy chapter fields usable', () => {
  const { record, year, resolve } = campaign();
  resolve(0,0,{faces:[1]});
  const [yearly, fortune] = year.groups[0].chapters;
  fortune.pending = { faces:[13] };
  const expected = JSON.parse(JSON.stringify(record));
  assert.deepEqual(importKnightRecord(JSON.stringify(record)), expected);

  fortune.pending.faces = [];
  assert.throws(() => importKnightRecord(JSON.stringify(record)), /saved event roll/);
  fortune.pending.faces = [13];

  yearly.resolved.checks = [null];
  assert.throws(() => importKnightRecord(JSON.stringify(record)), /Saved chapters/);
  yearly.resolved.checks = [];

  fortune.remaining = [{ id:'34', step:'missing' }];
  assert.throws(() => importKnightRecord(JSON.stringify(record)), /Saved chapters/);
  fortune.remaining = [];
  yearly.step = null;
  assert.equal(importKnightRecord(JSON.stringify(record)).years[485].groups[0].chapters[0].step, null);
});

test('table references and continuations point to existing sources', () => {
  const sourceTables = Object.values(tables).filter(({ helper, external }) => !helper && !external);
  assert.equal(sourceTables.length, 52);
  const motifs = new Set([...Object.keys(tables), 'phase-cover'].map((id) => folioOrnament(id).match(/data-motif="(.*?)"/)[1]));
  assert.equal(motifs.size,18);
  for (const { page, ...source } of sourceTables) {
    assert([1,2].includes(page), source.title);
    for (const step of [source, ...Object.values(source.steps)]) {
      for (const variant of [step, ...Object.values(step.variants || {})]) {
        const rows = [...(variant.rows || []), ...(variant.special || [])];
        const links = rows.flatMap(([, result]) => [
          ...result.next, ...(result.repeat ? [result.repeat] : [])
        ]);
        for (const link of [variant.fumble, variant.criticalNext, variant.alternative, variant.target, ...links].filter(Boolean)) {
          const { id, step } = typeof link === 'object' ? link : { id:link };
          assert(tables[id], source.title + ' points to ' + id);
          if (step) assert(tables[id].steps[step], tables[id].title + ' is missing ' + step);
          for (const follow of [...(link.context?.followOnResult?.onWin || []), ...(link.context?.followOnResult?.onLoss || [])]) {
            assert(tables[follow], source.title + ' condition points to ' + follow);
          }
        }
      }
    }
  }
});

test('Yearly Events waits for a player roll and opens its branch with an unmodified d20', () => {
  const { record, year, resolve } = campaign();
  record.knight.status = 'Landed';
  const [{ chapters }] = year.groups;
  assert.equal(chapters.length,1);
  assert.equal(chapters[0].resolved,undefined);
  assert.deepEqual(year.cursor,[0,0]);
  const opening = resolve(0,0,{faces:[13]});
  assert.equal(chapters[1].id,'37');
  assert.equal(opening.rollDescription,'d20 13');
  assert.deepEqual(nextCursor(year,0,0),[0,1]);
  const reopened = loadRecord({getItem:() => JSON.stringify(record)});
  assert.equal(beginYear(reopened,485,'yearly').groups[0].chapters[0].resolved.rollDescription,'d20 13');
  assert.deepEqual(year.groups.map(({id}) => id),['yearly']);
  const friend = preview({ id:'35',context:{} },record.knight,{faces:[2]});
  assert.equal(friend.rollDescription,'d6 2 +4 = 6');
});

test('a terminal reward resolves once, resumes, and reverses when its earlier result changes', () => {
  const { record, year, resolve } = campaign();
  resolve(0,0,{faces:[1]});
  year.cursor = nextCursor(year,0,0);
  const [{ chapters }] = year.groups;
  assert.equal(chapters[1].id,'34');
  resolve(0,1,{faces:[17]});
  resolve(0,1,{faces:[17]});
  assert.equal(totals(record).glory,500);
  assert.deepEqual(nextCursor(year,0,1),[-1,-1]);
  assert.deepEqual(year.groups.map(({id}) => id),['yearly']);
  setScore(record,'Awareness',14);
  const copy = loadRecord({ getItem:(key) => key === storageKey ? JSON.stringify(record) : null });
  assert.deepEqual(copy.years['485'].cursor,[0,1]);
  assert.equal(copy.years['485'].groups[0].chapters[1].resolved.rollDescription,'d20 17 +5 = 22');
  resolve(0,1,{faces:[10]});
  assert.match(chapters[1].resolved.text,/Report to the GM for a Luck roll\./);
  assert.equal(chapters.length,2);
  assert.equal(totals(record).glory,0);
  assert.equal(totals(record).abilities.Awareness,14);
  assert.equal(yearIsFinished(year),true);
});

test('quest rewards record the rolled Glory and show how it was calculated', () => {
  const rolls = tables['31'].steps.quest.abilities.map((name, index) =>
    ({ name, value:10, modifier:0, die:index === 5 ? 11 : 5 }));
  const reward = { key:'Roll quest Glory' };
  const quests = [
    { id:'31', step:'quest', submission:{ rolls }, faces:[1], glory:100, calculation:'1d6 × 100 = 1 × 100 = 100' },
    { id:'31', step:'quest', submission:{ rolls }, faces:[4], glory:400, calculation:'1d6 × 100 = 4 × 100 = 400' },
    { id:'29', step:'reward', submission:reward, faces:[6], glory:600, calculation:'1d6 × 100 = 6 × 100 = 600' },
    { id:'victory-reward', submission:reward, faces:[2,5], glory:700, calculation:'2d6 × 100 = (2 + 5) × 100 = 700' }
  ];
  for (const { id, step, submission, faces, glory, calculation } of quests) {
    const { record, year, resolve } = campaign();
    const chapter = year.groups[0].chapters[0];
    Object.assign(chapter,{ id, step });
    const picked = preview(chapter,record.knight,submission);
    const dice = faces.values();
    const staged = withOutcomeDice(chapter,picked,submission,() => dice.next().value);
    const result = resolve(0,0,staged);
    assert.deepEqual(result.resolution.effectFaces,faces);
    assert.equal(totals(record).glory,glory);
    if (id === '31') assert.equal(totals(record).abilities.Honor,1);
    const saved = loadRecord({ getItem:() => JSON.stringify(record) });
    assert.ok(eventResultMarkup(saved.years[485].groups[0].chapters[0]).includes(calculation));
  }
});

test('befriending the liege’s son records the d6 result as a GM handoff', () => {
  const { record, year, resolve } = campaign();
  record.knight.status = 'Landed';
  resolve(0,0,{faces:[6]});
  const submission = {faces:[5]};
  assert.throws(() => resolve(0,1,submission,{effectFaces:[7]}), /Invalid outcome dice/);

  for (const face of [1,6]) {
    const result = resolve(0,1,submission,{effectFaces:[face]});
    assert.equal(result.text,'Befriend the liege’s son. Report to the GM that you need ' + face + ' order benefit.');
    assert.deepEqual(result.effects, [
      {kind:'Relationship',label:'Friend: liege’s son',amount:undefined,unit:undefined}
    ]);
  }
  assert.equal(year.groups[0].chapters.length,2);
  assert.match(eventRecap(year),/Report to the GM that you need 6 order benefit\./);
});

test('a missed year starts with Summer Solo and reaches Yearly Events when it ends', () => {
  const { record, year, resolve } = campaign('missed');
  assert.deepEqual(year.groups.map(({id}) => id),['summer','yearly']);
  assert.equal(year.groups[1].chapters[0].resolved,undefined);
  const action = { alternative:true, key:'Generic at home' };
  const before = JSON.stringify(record);
  assert.equal(preview(year.groups[0].chapters[0],record.knight,action).entry.next[0],'5');
  assert.equal(JSON.stringify(record),before);
  resolve(0,0,action);
  resolve(0,1,{faces:[1]},{checks:['Awareness','Awareness']});
  year.cursor = nextCursor(year,0,1);
  assert.deepEqual(year.cursor,[1,0]);
  assert.equal(year.groups[1].chapters[0].resolved,undefined);
  resolve(1,0,{faces:[13]});
  assert.equal(year.groups[1].chapters[1].id,'37');
  resolve(1,1,{faces:[7]});
  assert.equal(yearIsFinished(year),true);
  const history = records(record).filter(({ kind }) => kind === 'Check');
  assert.equal(history.length,2);
  assert.notEqual(history[0].id,history[1].id);
  const [recap] = discordMessages(record,year);
  assert.match(recap,/### Summer Solo\n\nA Generic solo at home\.\n\n\*\*Generic\*\*\n1d6 = 1/);
  assert.match(recap,/### Solo Scenarios\n\n\*\*Saga Event\*\*/);
});

test('d20 outcomes keep the score, modifier, face, and critical or fumble separate', () => {
  assert.deepEqual(abilityRoll(19,5,16),{value:19,modifier:5,target:24,die:16,adjusted:20,outcome:'Critical'});
  assert.equal(abilityRoll(5,-9,16).outcome,'Fumble');
  assert.equal(abilityRoll(5,-9,15).outcome,'Failure');
  assert.equal(abilityRoll(20,0,20).outcome,'Critical');
  assert.equal(abilityRoll(12,0,20).outcome,'Fumble');
});

test('Courting applies the Appearance bands alongside the other modifiers', () => {
  const scores = [1,6,7,9,10,12,13,15,16,19,20,25];
  assert.deepEqual(scores.map(appearanceModifier),[-2,-2,-1,-1,0,0,1,1,2,2,3,3]);
  assert.throws(() => appearanceModifier(0),/Appearance/);
  const { record } = campaign();
  for (const step of ['flirting','romance']) {
    const chapter = {id:'41',step,context:{}};
    const roll = {name:'Flirting',value:10,modifier:6,die:18,appearance:17};
    const result = preview(chapter,record.knight,{rolls:[roll]});
    assert.equal(result.rolls[0].target,18);
    assert.equal(result.label,'Critical');
    const { appearance, ...legacyRoll } = roll;
    assert.equal(preview(chapter,record.knight,{rolls:[legacyRoll]}).rolls[0].target,16);
  }
});

test('the Knight Sheet spells out attributes and ignores current and legacy attribute checks', () => {
  const { record, year, resolve } = campaign();
  const [{ chapters }] = year.groups;
  chapters[0].id = '44';
  setScore(record,'APP',13);
  const submission = {variant:'Unwed',rolls:[
    {name:'Flirting',value:10,modifier:0,die:6},
    {name:'Appearance',value:13,modifier:0,die:7},
    {name:'Dancing',value:10,modifier:0,die:15}
  ]};
  const outcome = preview(chapters[0],record.knight,submission);
  assert.equal(outcome.label,'2');
  assert.deepEqual(outcome.entry.checks.map(({ name }) => name),['Flirting']);
  const result = resolve(0,0,submission,{checks:['Flirting','Appearance']});
  assert.deepEqual(result.checks.map(({ name }) => name),['Flirting']);
  result.checks.push({name:'APP',kind:'Skill'});
  const sheet = knightSheet(record);
  assert.match(sheet,/<td>Appearance<\/td>\s*<td>\s*<input[^>]*data-sheet-score="APP"/);
  assert.doesNotMatch(sheet.match(/<h3>Attributes<\/h3>[\s\S]*?<\/table>/)[0],/Pending experience/);
  assert.doesNotMatch(sheet,/data-pending="APP"/);
  assert.deepEqual(experienceChecks(year).map(({ name }) => name),['Flirting']);
});

test('Challenge compares opposed criticals and successes, and records each drawn round', () => {
  const { record } = campaign();
  const chapter = { id:'28', step:'outcome', context:{} };
  const cases = [
    { value:4, modifier:6, dice:[4,9], label:'Won' },
    { value:10, dice:[8,20], label:'Won' },
    { value:10, dice:[15,19,7,7,7,8], label:'Lost', draws:2 },
    { value:23, modifier:-3, dice:[17,20,20,20], label:'Won', draws:1 },
    { value:4, modifier:-5, dice:[4,1], label:'Won' }
  ];
  for (const { value, modifier = 0, dice, label, draws = 0 } of cases) {
    const challenge = rollChallenge({name:'Sword',value},modifier,() => dice.shift());
    const outcome = preview(chapter,record.knight,{challenge},modifier);
    assert.equal(outcome.label,label);
    assert.equal(challenge.rounds.length,draws + 1);
    assert.equal([...outcome.rollDescription.matchAll(/· Draw/g)].length,draws);
    assert.equal(dice.length,0);
  }
  assert.throws(() => rollChallenge({name:'Sword',value:0},-5),/can win/);
  assert.match(referenceView('28'),/<td>Draw<\/td><td>Both sides roll again\./);
});

test('a Challenge carries its rolled skill modifier, terms and wager into Deed’s win or loss', () => {
  for (const wins of [true,false]) {
    const { record, year, resolve } = campaign();
    const [group] = year.groups;
    group.chapters[0].id = '42';
    resolve(0,0,{faces:[2]});
    resolve(0,1,{faces:[6]},{effectFaces:[3]});
    resolve(0,2,{faces:[2]});
    resolve(0,3,{faces:[5]});
    const restored = loadRecord({getItem:() => JSON.stringify(record)});
    const [savedGroup] = restored.years[485].groups;
    assert.deepEqual(challengeSetup(savedGroup,4),{
      modifier:3,terms:'On foot to first blood.',wager:'Armor and horse.'
    });
    const result = resolveChapter({group:savedGroup,index:4,knight:restored.knight,
      submission:{challenge:{name:'Sword',value:10,rounds:[[wins ? 10 : 11,12]]}},resolution:{}
    });
    assert.equal(result.label,wins ? 'Won' : 'Lost');
    assert.equal(savedGroup.chapters[5].id,wins ? '43' : '47');
    assert.match(result.rollDescription,/Sword 10 \+ 0 \(target 10\)/);
    assert.match(result.rollDescription,/Opponent 10 \+ 3 \(target 13\)/);
  }
});

test('social challenges use their originating wager and phrase losses as failed objectives', () => {
  const rolls = (names, faces) => names.map((name, index) => ({ name, value:10, modifier:0, die:faces[index] }));
  const cases = [
    { id:'40', wager:'Courting.', objective:'begin courting', actions:[
      { variant:'Not courting', rolls:rolls(['Loyalty (Lord)','Honor','Courtesy'],[5,6,14]) }
    ] },
    { id:'44', wager:'Peasant rape accusation.', objective:'clear your name of the accusation', actions:[
      { variant:'Married', rolls:rolls(['Flirting','APP','Dancing'],[14,15,16]) },
      { rolls:rolls(['Honor'],[14]) }
    ] },
    { id:'46', wager:'Freedom.', objective:'prove your innocence', actions:[
      { variant:'Unwed', rolls:rolls(['Intrigue','Deceitful','Prudent'],[20,15,16]) },
      { faces:[1] }
    ] },
    { id:'46', wager:'Freedom.', objective:'prove your innocence', actions:[
      { variant:'Unwed', rolls:rolls(['Intrigue','Deceitful','Prudent'],[5,15,16]) }
    ] },
    { id:'50', wager:'Wife’s chastity.', objective:'vindicate your wife’s chastity', actions:[
      { rolls:rolls(['Chaste','Trusting','Forgiving'],[5,6,7]) }
    ] }
  ];
  for (const { id, wager, objective, actions } of cases) {
    for (const wins of [true,false]) {
      const { record, year, resolve } = campaign();
      const [group] = year.groups;
      group.chapters[0].id = id;
      actions.forEach((action, index) => resolve(0,index,action,index === 0 && ['44','46'].includes(id)
        ? {note:'The GM recorded the event.'} : {}));
      const index = actions.length;
      assert.equal(group.chapters[index].id,'28');
      resolve(0,index,{faces:[1]});
      resolve(0,index + 1,{faces:[2]});
      const outcomeIndex = index + 2;
      assert.equal(group.chapters[outcomeIndex].step,'outcome');
      assert.equal(challengeSetup(group,outcomeIndex).wager,wager);
      const challenge = {name:'Sword',value:10,rounds:[[wins ? 10 : 11,4]]};
      const result = resolve(0,outcomeIndex,{challenge});
      assert.equal(result.text,wins ? objective[0].toUpperCase() + objective.slice(1) + '.' : 'Failed to ' + objective + '.');
      assert.deepEqual(result.effects.map(({ label }) => label),
        id === '46' && !wins ? ['Wager · ' + wager,'You are found guilty.'] : ['Wager · ' + wager]);
      if (id === '40') assert.equal(group.chapters[outcomeIndex + 1]?.id,wins ? '41' : undefined);
      if (id === '50') assert.equal(totals(record).abilities['Love (Family)'],1);
    }
  }
});

test('the Fight pool counts successes and keeps printed critical and fumble consequences', () => {
  const { record } = campaign();
  const rolls = [
    { name:'Valorous', value:14, modifier:0, die:14 },
    { name:'Sword', value:10, modifier:0, die:20 },
    { name:'Riding', value:12, modifier:0, die:8 }
  ];
  const { entry, label, rollDescription } = preview({ id:'19',context:{} },record.knight,{rolls});
  assert.equal(label,'2');
  assert.match(rollDescription,/Critical.*Fumble.*Success/s);
  assert.equal(entry.effects.filter(({ kind }) => kind === 'Glory').map(({ amount }) => amount).reduce((sum, amount) => sum+amount),35);
  assert.equal(entry.next[0],'6');
  assert.deepEqual(entry.checks.map(({ name }) => name),['Valorous','Riding']);
});

test('Hunt keeps the row award and names each critical bonus, including in an older save', () => {
  const { record, year, resolve } = campaign();
  const [chapter] = year.groups[0].chapters;
  chapter.id = '26';
  const hunt = (faces) => ({
    rolls:['Hunting','Riding','Spear'].map((name, index) => ({ name, value:10, modifier:0, die:faces[index] }))
  });
  const assisted = preview(chapter,record.knight,hunt([10,11,11]));
  assert.deepEqual(assisted.entry.checks[0].options,['Awareness','Compose']);

  const submission = hunt([10,10,11]);
  const result = preview(chapter,record.knight,submission);
  assert.equal(result.label,'2');
  assert.deepEqual(result.entry.checks[0].options,['Awareness','First Aid']);
  assert.throws(() => resolve(0,0,submission,{ awardFields:['Compose'] }),/Awareness or First Aid/);
  const saved = resolve(0,0,submission,{ awardFields:['First Aid','Horn','Hunting','Riding'] });
  assert.deepEqual(saved.checks.map(({ name }) => name),['First Aid','Horn','Hunting','Riding']);
  assert.equal(totals(record).glory,30);
  for (const markup of [eventResultMarkup(chapter), discordMessages(record,year).join('\n')]) {
    assert.match(markup,/Gain £1 in goods and 10 Glory/);
    assert.match(markup,/\+10 Glory for a critical in Hunting/);
    assert.match(markup,/\+10 Glory for a critical in Riding/);
  }
  for (const effect of saved.effects) delete effect.criticalAbility;
  assert.match(eventResultMarkup(chapter),/\+10 Glory for a critical in Hunting/);
  assert.match(eventResultMarkup(chapter),/\+10 Glory for a critical in Riding/);
  assert.equal(totals(record).glory,30);
});

test('Patrol applies its critical bonus to both single rolls and the spoor pool', () => {
  const { record } = campaign();
  const critical = (name) => ({ name, value:10, modifier:0, die:10 });
  const gate = preview({ id:'24',step:'spoor',context:{} },record.knight,{ rolls:[critical('Hunting')] });
  assert.deepEqual(gate.entry.effects.map(({ kind, amount, criticalAbility }) => [kind,amount,criticalAbility]),
    [['Glory',10,'Hunting']]);
  const pool = preview({ id:'24',step:'spoor-pass',context:{} },record.knight,{
    rolls:[critical('Riding'),critical('Bow'),{ ...critical('Awareness'), die:11 }]
  });
  assert.deepEqual(pool.entry.effects.map(({ kind, amount, criticalAbility }) => [kind,amount,criticalAbility]),[
    ['Item',1,undefined],['Item',1,undefined],['Glory',10,'Riding'],['Glory',10,'Bow']
  ]);
});

test('the chosen Challenge wager carries through to the opposed roll', () => {
  const { year, resolve } = campaign();
  const [group] = year.groups;
  group.chapters[0].id = '28';
  resolve(0,0,{ faces:[1] });
  resolve(0,1,{ faces:[2] });
  resolve(0,2,{ faces:[3] });
  assert.equal(group.chapters[3].step,'wager-choice');
  resolve(0,3,{ key:'Horse' });
  assert.equal(group.chapters[4].step,'outcome');
  assert.equal(challengeSetup(group,4).wager,'Horse.');
});

test('Tilt adds +3 on each success while carrying the opening bonus and difficulty', () => {
  const { record, year, resolve } = campaign();
  const [group] = year.groups;
  group.chapters[0].id = '25';
  resolve(0,0,{ key:'Enter' });
  resolve(0,1,{ rolls:['Valorous','Riding','Tourney'].map((name) => ({ name, value:10, modifier:0, die:5 })) });
  resolve(0,2,{ key:'Both' });
  resolve(0,3,{ faces:[2] });

  const lance = (modifier, die = 5) => ({ rolls:[{ name:'Lance', value:10, modifier, die }] });
  for (const [round, modifier] of [1,4,7].entries()) {
    const index = round + 4;
    const { step, context } = group.chapters[index];
    assert.equal(step,'tilt');
    assert.equal(context.modifier,modifier);
    assert.equal(context.difficulty,2);
    assert.equal(resolve(0,index,lance(modifier),{ note:'The GM recorded Glory.' }).label,'Success');
  }
  const next = group.chapters[7];
  assert.equal(next.context.modifier,10);
  const load = () => loadRecord({ getItem:() => JSON.stringify(record) }).years[485].groups[0].chapters[7];
  assert.equal(load().context.modifier,10);
  next.context.modifier = 1; // Older saves reset the next round to the opening modifier.
  assert.equal(load().context.modifier,10);
  next.pending = lance(1);
  assert.equal(load().pending.rolls[0].modifier,1);
  delete next.pending;
  next.context.modifier = 10;

  assert.equal(resolve(0,7,lance(12),{ note:'The GM recorded Glory.' }).label,'Success');
  assert.equal(group.chapters[8].context.modifier,15);
  assert.equal(resolve(0,8,lance(15,15),{ effectFaces:[1,1,1] }).label,'Critical');
  assert.equal(group.chapters[9].step,'melee');
});

test('a pending outcome keeps its original modifier and dice across a reload', () => {
  const { record, year, resolve } = campaign();
  resolve(0,0,{faces:[1]});
  record.knight.status = 'Landed';
  const goodFortune = year.groups[0].chapters[1];
  const submission = { faces:[13], tableBonus:10 };
  goodFortune.pending = withOutcomeDice(goodFortune,preview(goodFortune,record.knight,submission),submission,() => 6);
  record.knight.status = 'Knight';
  const loaded = loadRecord({ getItem:() => JSON.stringify(record) });
  const pending = loaded.years['485'].groups[0].chapters[1].pending;
  const result = resolve(0,1,pending);
  assert.equal(result.text,'Find 6£ in coins.');
  assert.deepEqual(result.resolution.effectFaces,[6]);
  assert.equal(totals(record).pounds,6);
  assert.equal(goodFortune.pending,undefined);
});

test('a saved Luck chapter keeps its GM ruling and Discord splits long entries', () => {
  const { record, year, resolve } = campaign();
  year.groups[0].chapters[0].id = 'luck';
  assert.throws(() => resolve(0,0,{key:'Record ruling'}),/Gamemaster/);
  const note = 'A long ruling. '.repeat(225);
  resolve(0,0,{key:'Record ruling'},{note});
  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  assert.equal(restored.years[485].groups[0].chapters[0].resolved.resolution.note, note);
  const messages = discordMessages(record,year);
  assert(messages.length > 1);
  assert(messages.every((message) => message.length <= 2000 && message.startsWith('## Year 485')));
  assert(messages.some((message) => message.includes('**Luck**')));
  assert(messages.every((message) => !message.includes('**Yearly Events**')));
});

test('a Conquest Fight hands Luck to the GM on a win and keeps the Fight rewards and queued follow-ups', () => {
  for (const wins of [true, false]) {
    const { year, resolve } = campaign();
    const [group] = year.groups;
    group.chapters[0].id = '22';
    resolve(0, 0, { rolls:[{ name:'Loyalty (Lord)', value:10, modifier:0, die:15 }] });
    assert.equal(group.chapters[1].id, '19');
    group.chapters[1].remaining.push('35');
    const rolls = tables['19'].abilities.map((name) => ({ name, value:10, modifier:0, die:wins ? 5 : 15 }));
    const result = resolve(0, 1, { rolls });
    if (wins) {
      assert.match(result.text, /Report to the GM for a Luck roll\./);
      assert.ok(result.effects.some(({ kind, amount }) => kind === 'Glory' && amount === 50));
      assert.equal(group.chapters[2].id, '35');
      assert.equal(group.chapters.length, 3);
    } else {
      assert.doesNotMatch(result.text, /Luck/);
      assert.equal(group.chapters[2].step, 'lose');
    }
  }
});

test('Loot resolves both bonus rolls with the plunder modifier even when the first reports Luck', () => {
  const { record, year, resolve } = campaign();
  const [{ chapters }] = year.groups;
  resolve(0,0,{faces:[1]});
  resolve(0,1,{faces:[1]});
  resolve(0,2,{faces:[6],plunder:['Cruel','Selfish']});
  resolve(0,3,{faces:[5]});
  assert.deepEqual(nextCursor(year,0,3),[0,4]);
  assert.match(resolve(0,4,{faces:[3]}).text,/Report to the GM for a Luck roll/);
  year.cursor = nextCursor(year,0,4);
  assert.deepEqual(year.cursor,[0,5]);
  assert.equal(yearIsFinished(year),false);

  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  const restoredYear = restored.years[485];
  const [group] = restoredYear.groups;
  const secondRoll = group.chapters[5];
  assert.equal(secondRoll.step,'bonus');
  assert.notEqual(chapters[4].idempotencyKey,secondRoll.idempotencyKey);
  const result = resolveChapter({ group, index:5, knight:restored.knight, submission:{ faces:[1] }, resolution:{} });
  assert.equal(result.rollDescription,'d6 1 +2 = 3');
  assert.ok(result.effects.some(({ label }) => label === 'Courser, tack and gear'));
  assert.equal(yearIsFinished(restoredYear),true);
});

test('the mixed Loot bonus records separate goods and coin totals in one result', () => {
  const { record, year, resolve } = campaign();
  const [{ chapters }] = year.groups;
  resolve(0,0,{faces:[1]});
  resolve(0,1,{faces:[1]});
  resolve(0,2,{faces:[6],plunder:['Cruel','Selfish','Vengeful','Worldly']});
  const dice = [2,3,6];
  const submission = {faces:[6]};
  const bonus = chapters[3];
  const staged = withOutcomeDice(bonus,preview(bonus,record.knight,submission),submission,() => dice.shift());
  const result = resolve(0,3,staged);
  assert.equal(result.text,'Gain 5£ in goods and 6£ in coins.');
  assert.deepEqual(result.resolution.effectFaces,[2,3,6]);
  assert.deepEqual(result.effects.map(({ kind, amount }) => [kind,amount]),[['Item',5],['Money',6]]);
  assert.match(eventResultMarkup(bonus),/Consequence roll · 2d6 = 2 \+ 3 = 5\nConsequence roll · 1d6 = 6/);
  assert.equal(chapters.length,4);
  assert.equal(totals(record).pounds,6);
  assert.equal(resolve(0,3,submission),result);
});

test('a follow-up resolves its own consequence before the next queued table', () => {
  const { year, resolve } = campaign();
  const [{ chapters }] = year.groups;
  chapters[0].id = '10';
  const roll = (name, die) => ({ name, die, value:10, modifier:0 });
  resolve(0,0,{variant:'Courting',rolls:[roll('Devotion',20), roll('Chaste',15)]},{note:'GM resolved the negative shield.'});
  assert.equal(chapters[1].id,'6');
  resolve(0,1,{faces:[5]});
  assert.equal(chapters[2].id,'13');
  resolve(0,2,{rolls:['Honor','Temperate','Valorous'].map((name) => roll(name,15))});
  assert.equal(chapters[3].id,'47');
  assert.deepEqual(nextCursor(year,0,2),[0,3]);
});

test('recorded events and the Discord recap show each consequence once', () => {
  const { record, year, resolve } = campaign();
  record.knight.status = 'Landed';
  resolve(0,0,{faces:[16]});
  resolve(0,1,{faces:[1]});
  resolve(0,2,{variant:'Unwed',key:'Record loss'});
  savePhaseEntry(year,{id:'experience',note:'',complete:true});
  savePhaseEntry(year,{id:'family',note:'',complete:true});
  savePhaseEntry(year,{id:'economy',note:'I bought a moat.',complete:true});
  saveRollFields(year,'marriage',{status:'Unwed',courtesy:'13'});
  rollPhase(record,year,'marriage',() => 1);
  assert.match(knightSheet(record), /Year and source[\s\S]*data-resume-year="485" aria-label="Open campaign year 485 in Play">485<\/button>/);
  const [recap] = discordMessages(record,year);
  assert.equal(recap,[
    '## Year 485',
    '### 1. Solo Scenarios & Yearly Events\n\n**Bad Fortune**\n1d20+10 = 11\nResolve the result for your marital status.',
    '**Bad Fortune**\n• Lose a Love or Amor.',
    '### 2. Experience Rolls · Complete',
    '### 8. Family Rolls\nCourtesy 13 · 1d20 = 1 · Success\n• You have a bride! Tell the GM about the match.',
    '### 9. Economy\nI bought a moat.'
  ].join('\n\n'));
  const journal = eventRecap(year);
  assert.match(journal,/Yearly Events<\/span>\s*<\/summary>\s*<disclosure-panel>\s*<p class="notice roll-notice">1d20 = 16/);
  assert.equal(journal.match(/Lose a Love or Amor\./g).length,1);
  assert.match(journal,/<li>Lose a Love or Amor\.<\/li>/);
  assert.doesNotMatch(journal,/Record loss/);
});

test('Bliss sends Good Fortune to the heir and keeps the award out of the knight’s totals', () => {
  const { record, year, resolve } = campaign();
  resolve(0,0,{faces:[8]});
  resolve(0,1,{variant:'Married',rolls:[{name:'Love (Wife)',value:12,modifier:0,die:12}]});
  resolve(0,2,{faces:[4],bliss:4});
  assert.equal(year.groups[0].chapters[3].context.beneficiary,'Heir');
  resolve(0,3,{faces:[17],beneficiaryStatus:'Knight'});
  assert.equal(totals(record).glory,0);
  assert.deepEqual(records(record).map(({ kind, beneficiary, amount }) => ({ kind, beneficiary, amount })),
    [{kind:'Glory',beneficiary:'Heir',amount:500}]);
});

test('Play offers an unmodified Yearly Event roll before the modified Saga Event roll', async () => {
  const originalElement = globalThis.HTMLElement;
  const originalRegistry = globalThis.customElements;
  const originalFormData = globalThis.FormData;
  globalThis.HTMLElement = class {};
  globalThis.customElements = { define() {} };
  globalThis.FormData = class extends Map {
    constructor(form) { super(form.values); }
    getAll(name) { return this.has(name) ? [this.get(name)] : []; }
  };
  try {
    const { BookChapter } = await import('../js/components/common/book-chapter.mjs');
    const { record, year, resolve } = campaign();
    record.knight.status = 'Landed';
    const chapter = (index, isDebugMode = false) => new BookChapter().configure({
      chapter:year.groups[0].chapters[index], knight:record.knight, groupTitle:'Yearly Events', year:year.year, isDebugMode
    });
    const yearly = chapter(0);
    assert.match(yearly.innerHTML,/<page-cover[^>]*><p class="kicker"><a href="#tables\/yearly">Table Yearly<\/a> · <a[^>]*>Year 485<\/a><\/p>/);
    const missed = campaign('missed');
    const solo = new BookChapter().configure({ chapter:missed.year.groups[0].chapters[0], knight:missed.record.knight, year:485 });
    assert.match(solo.innerHTML,/<p class="kicker"><a href="#tables\/summer">Table Solo<\/a> · <a[^>]*>Year 485<\/a><\/p>/);
    assert.match(yearly.innerHTML,/data-action="roll" data-prefix="face">Roll 1d20<\/button>/);
    assert.match(yearly.innerHTML,/name="face0" value=""/);
    assert.match(yearly.innerHTML,/<dice-entry>\s*<button[^>]*data-prefix="face">Roll 1d20<\/button>\s*<div class="manual-roll[^"]*" hidden>[\s\S]*?data-submit-roll type="submit" disabled>Use entered roll/);
    assert.match(chapter(0, true).innerHTML,/<div class="manual-roll[^"]*">[\s\S]*?data-submit-roll type="submit">Use entered roll/);
    yearly.emit = (action, { submission, resolution }) => {
      assert.equal(action,'resolve');
      assert.equal(submission.tableBonus,0);
      resolve(0,0,submission,resolution);
    };
    const form = {
      dataset:{ variant:'' }, values:[], elements:[{ validity:{ valid:false } }],
      querySelectorAll:() => [], requestSubmit:() => yearly.submitAction(form)
    };
    const diceEntry = {
      roll() {
        form.values.push(['face0','13']);
        form.elements[0].validity.valid = true;
        return [{ field:'face0', sides:20, value:13 }];
      }
    };
    yearly.rollDigitally({ form, dataset:{ action:'roll' }, closest:() => diceEntry });
    assert.match(chapter(0).innerHTML,/<p class="notice roll-notice">1d20 = 13<\/p>/);
    assert.doesNotMatch(chapter(0).innerHTML,/data-action="edit"/);
    assert.match(chapter(0, true).innerHTML,/<button[^>]*data-action="edit">Change result<\/button>/);
    assert.match(chapter(0).innerHTML,/<button[^>]*data-action="next">Continue<\/button>/);
    const component = chapter(1);
    assert.match(component.innerHTML,/<page-cover[^>]*><p class="kicker"><a href="#tables\/37">Table 37<\/a> · <a[^>]*>Year 485<\/a><\/p>/);
    assert.match(component.innerHTML,/Roll 1d20\+10/);
    assert.match(component.innerHTML,/<p[^>]*>\+10 · Landed<\/p>/);
    assert.doesNotMatch(component.innerHTML,/Table modifier|Preview|Copy for Discord/);
    const actions = [];
    component.emit = (action, data) => actions.push({action,...data});
    component.submitAction({dataset:{variant:''},values:[['face0','2']]});
    assert.equal(actions.length,1);
    assert.equal(actions[0].action,'resolve');
    assert.equal(actions[0].submission.tableBonus,10);

    resolve(0,0,{faces:[6]});
    const friend = chapter(1);
    friend.emit = (action, { submission, resolution }) => {
      assert.equal(action,'resolve');
      resolve(0,1,submission,resolution);
    };
    friend.submitAction({dataset:{variant:''},values:[['face0','5']]});
    assert.match(chapter(1).innerHTML,/Report to the GM that you need [1-6] order benefit\./);
    assert.match(chapter(1).innerHTML,/Consequence roll · 1d6 = [1-6]/);
    assert.doesNotMatch(chapter(1).innerHTML,/effectDie|Record a mechanical change/);
  } finally {
    globalThis.HTMLElement = originalElement;
    globalThis.customElements = originalRegistry;
    globalThis.FormData = originalFormData;
  }
});

test('a chapter reattaches its listeners once and keeps its rendered state when reconnected', async () => {
  const originalElement = globalThis.HTMLElement;
  const originalRegistry = globalThis.customElements;
  globalThis.HTMLElement = class {};
  globalThis.customElements = { define() {} };
  try {
    const { BookChapter } = await import('../js/components/common/book-chapter.mjs');
    const { record, year } = campaign();
    const component = new BookChapter().configure({ chapter:year.groups[0].chapters[0], knight:record.knight });
    const target = new EventTarget();
    const markup = component.innerHTML;
    let clicks = 0;
    component.addEventListener = target.addEventListener.bind(target);
    component.onClick = () => { clicks += 1; };

    component.connectedCallback();
    target.dispatchEvent(new Event('click'));
    assert.equal(clicks, 1);
    component.disconnectedCallback();
    target.dispatchEvent(new Event('click'));
    assert.equal(clicks, 1);
    component.connectedCallback();
    target.dispatchEvent(new Event('click'));
    assert.equal(clicks, 2);
    assert.equal(component.innerHTML, markup);
    component.disconnectedCallback();
  } finally {
    globalThis.HTMLElement = originalElement;
    globalThis.customElements = originalRegistry;
  }
});

test('a table choice preselects its first option and preserves a recorded selection when editing', async () => {
  const originalElement = globalThis.HTMLElement;
  const originalRegistry = globalThis.customElements;
  globalThis.HTMLElement = class {};
  globalThis.customElements = { define() {} };
  try {
    const { BookChapter } = await import('../js/components/common/book-chapter.mjs');
    const { record, year, resolve } = campaign();
    const [{ chapters }] = year.groups;
    chapters[0].id = '2';
    resolve(0,0,{faces:[5]});
    const model = { chapter:chapters[1], knight:record.knight };
    const component = new BookChapter().configure(model);
    assert.match(component.innerHTML,/<option value="Amuse" selected>Amuse<\/option>/);
    assert.doesNotMatch(component.innerHTML,/Choose a result|<option value="">/);
    resolve(0,1,{key:'Garrison'});
    component.editing = true;
    component.render();
    assert.match(component.innerHTML,/<option value="Garrison" selected>Garrison<\/option>/);

    assert.match(setupView(record),/<select id="saved-years">\s*<option value="" selected>Choose a year/);
  } finally {
    globalThis.HTMLElement = originalElement;
    globalThis.customElements = originalRegistry;
  }
});

test('ability and heir-status dropdowns start with usable values', async () => {
  const originalElement = globalThis.HTMLElement;
  const originalRegistry = globalThis.customElements;
  globalThis.HTMLElement = class {};
  globalThis.customElements = { define() {} };
  try {
    const { BookChapter } = await import('../js/components/common/book-chapter.mjs');
    const { record } = campaign();
    const knight = { ...record.knight, marriage:'Married' };
    const scores = () => ({ Chaste:13, 'Love (Wife)':17, Flirting:10, Dancing:11, Orate:12 });
    const model = { chapter:{ id:'36', context:{} }, knight, scores };
    const component = new BookChapter().configure(model);
    assert.match(component.innerHTML,/<select name="ability0" required><option value="Chaste" selected>/);
    assert.match(component.innerHTML,/name="score0" value="13"/);
    assert.match(component.innerHTML,/<div class="manual-roll[^"]*" hidden>[\s\S]*?name="abilityDie0-0"/);
    component.configure({ ...model, isDebugMode:true });
    assert.match(component.innerHTML,/<div class="manual-roll[^"]*">[\s\S]*?name="abilityDie0-0"/);

    component.entrySnapshot = { rolls:[{ name:'Love (Wife)', value:17 }] };
    component.render();
    assert.match(component.innerHTML,/<option value="Love \(Wife\)" selected>/);
    assert.match(component.innerHTML,/name="score0" value="17"/);

    component.configure({ chapter:{ id:'42', step:'abilities', context:{} }, knight, scores });
    assert.deepEqual([...component.innerHTML.matchAll(/<option value="([^"]*)" selected>/g)].map(([,value]) => value),
      ['Flirting','Dancing','Orate']);
    assert.doesNotMatch(component.innerHTML,/<option value="">/);

    component.configure({ chapter:{ id:'34', context:{ beneficiary:'Heir' } }, knight, scores });
    assert.match(component.innerHTML,/<select name="beneficiaryStatus" required><option value="Knight" selected>Knight \+5/);
    component.entrySnapshot = { beneficiaryStatus:'Landed' };
    component.render();
    assert.match(component.innerHTML,/<option value="Landed" selected>Landed \+10/);
    assert.match(component.innerHTML,/Roll 1d20\+10/);
  } finally {
    globalThis.HTMLElement = originalElement;
    globalThis.customElements = originalRegistry;
  }
});


test('Play follows the nine reference steps and ends with the year recap', () => {
  const { record, year } = campaign();
  const order = [];
  for (let id = currentPhaseStep(year).id; id; id = followingPhaseStep(id)) order.push(id);
  assert.deepEqual(order, ['events','experience','aging','training','glory','bonuses','household','family','economy','recap']);
  savePhaseEntry(year,{id:'economy',note:'  Updated the treasury. ',complete:true});
  selectPhaseStep(year,'family');
  const loaded = loadRecord({getItem:() => JSON.stringify(record)});
  const loadedYear = loaded.years['485'];
  assert.equal(currentPhaseStep(loadedYear).id,'family');
  assert.equal(phaseProgress(loadedYear),1);
  const guide = phaseLayout(loadedYear,guideStepMarkup(loadedYear,stepById('family')));
  assert.match(guide,/<play-view\b[\s\S]*<phase-play>/);
  assert.match(guide,/<phase-rail role="navigation" aria-label="Winter Phase progress">[\s\S]*<select data-phase-jump>/);
  assert.match(guide,/data-form="phase-entry" data-step="family" hidden/);
  assert.match(guide,/data-action="add-phase-note" aria-haspopup="dialog">Add note/);
  assert.match(guide,/data-form="phase-note" data-step="family"/);
  assert.match(guide,/<phase-entry data-phase-entry="family">\s*<phase-notes[^>]*data-phase-notes hidden>\s*<h3>Notes<\/h3>\s*<p contenteditable="plaintext-only"/);
  assert.match(guide,/href="#play\/new"[^>]*>Campaign year 485/);
  assert.deepEqual([...guide.matchAll(/data-phase-step="([^"]+)"/g)].map(([,id]) => id), order);
  assert.match(guide,/data-phase-step="family" aria-current="step"/);
  const reference = phaseReference(loadedYear, 'economy');
  assert.equal([...reference.matchAll(/<details name="winter-phase-steps"/g)].length,9);
  assert.equal([...reference.matchAll(/<details name="winter-phase-steps" open>/g)].length,1);
  assert.match(reference,/<li id="phase-economy">\s*<details name="winter-phase-steps" open>/);
  assert.match(reference,/data-phase-step="family">Open step/);
  assert.match(reference,/05<\/span>\s*<span>Calculate Glory/);
  assert.match(reference,/07<\/span>\s*<span>Household<\/span>/);
  assert.match(reference,/<li id="phase-household">[\s\S]*<h3>Advancement<\/h3>[\s\S]*<li id="phase-family">/);
  assert.doesNotMatch(reference,/phase-rail|Blank in the handout|Updated the treasury|copy-year/);
  assert.match(yearRecap(record,loadedYear),/<phase-play>[\s\S]*<discord-recap\b[\s\S]*data-action="copy-year"/);
  assert.match(guideStepMarkup(loadedYear,stepById('economy')),/data-phase-note>Updated the treasury\.<\/p>/);
  assert.match(discordMessages(record,year).join(''),/Updated the treasury/);
});

test('Play Economy only shows changes for the displayed year', () => {
  const { record, year } = campaign();
  const nextYear = beginYear(record,486,'yearly');
  saveRollFields(year,'marriage',{ status:'Unwed', courtesy:'1' });
  rollPhase(record,year,'marriage',(sides) => sides === 20 ? 10 : 4);
  const economy = stepById('economy');
  assert.match(guideStepMarkup(year,economy,record),/Net cash change \+£4/);
  const empty = guideStepMarkup(nextYear,economy,record);
  assert.match(empty,/No equipment or money changes recorded this year/);
  assert.doesNotMatch(empty,/£4|Earlier equipment and money/);

  saveRollFields(nextYear,'marriage',{ status:'Unwed', courtesy:'1' });
  rollPhase(record,nextYear,'marriage',(sides) => sides === 20 ? 10 : 2);
  const current = guideStepMarkup(nextYear,economy,record);
  assert.match(current,/Net cash change \+£2/);
  assert.doesNotMatch(current,/£4|Earlier equipment and money/);
});

test('Play hides step actions until the applicable rolls are resolved', () => {
  const { record, year, resolve } = campaign();
  const actionsHidden = (step) => new RegExp('data-form="phase-entry" data-step="' + step + '" hidden')
    .test(guideStepMarkup(year,stepById(step),record));

  assert.equal(actionsHidden('training'),false);
  const householdMarkup = () => guideStepMarkup(year,stepById('household'),record);
  assert.equal(actionsHidden('household'),false);
  assert.match(householdMarkup(), /data-household-roll disabled/);
  assert.match(householdMarkup(), /data-household-add>Add household member<\/button>/);
  assert.equal(actionsHidden('experience'),false);
  const experienceMarkup = () => guideStepMarkup(year,stepById('experience'),record);
  assert.doesNotMatch(experienceMarkup(),/>Roll experience<\/button>/);
  assert.equal(actionsHidden('aging'),true);
  const agingMarkup = () => guideStepMarkup(year,stepById('aging'),record);
  assert.match(agingMarkup(),/Enter your knight’s birth year\.<\/p>\s*<\/phase-instructions>\s*<div class="aging-birth-row">/);
  assert.match(agingMarkup(),/name="birth"[^>]+max="485"[^>]+required/);
  assert.match(agingMarkup(),/>Update<\/button>/);
  assert.doesNotMatch(agingMarkup(),/Roll aging/);
  record.knight.birthYear = 451;
  assert.equal(actionsHidden('aging'),false);
  assert.match(agingMarkup(),/data-roll-actions>\s*<button[^>]*disabled/);
  assert.doesNotMatch(agingMarkup(),/name="birth"/);
  record.knight.birthYear = 450;
  assert.equal(actionsHidden('aging'),true);
  assert.match(agingMarkup(),/data-roll-actions>\s*<button[^>]*>Roll aging/);
  assert.doesNotMatch(agingMarkup(),/class="phase-results"/);
  rollPhase(record,year,'aging',() => 3);
  assert.equal(actionsHidden('aging'),false);
  assert.match(agingMarkup(),/data-roll-actions>\s*<button[^>]*disabled>Roll aging/);
  assert.match(agingMarkup(),/2d6 rolled 3 \+ 3 = 6/);

  resolve(0,0,{faces:[1]});
  resolve(0,1,{faces:[17]},{checks:['Awareness']});
  const [check] = experienceChecks(year);
  assert.equal(actionsHidden('experience'),true);
  assert.match(experienceMarkup(),/<button[^>]* disabled>Roll experience<\/button>/);
  saveRollFields(year,'experience',{ [check.id]:'0' });
  assert.match(experienceMarkup(),/<button class="button" type="submit">Roll experience<\/button>/);
  rollPhase(record,year,'experience',() => 3);
  assert.equal(actionsHidden('experience'),false);
  assert.match(experienceMarkup(),/<button[^>]* disabled>Roll experience<\/button>/);
  saveRollFields(year,'experience',{ [check.id]:'12' });
  assert.equal(actionsHidden('experience'),false);

  const household = {
    'a:name':'Elain', 'a:birth':'465', 'a:gender':'Female',
    'a:skill:hunting:label':'Hunting', 'a:skill:hunting:value':'12'
  };
  saveHouseholdFields(record,year,household);
  assert.equal(actionsHidden('household'),true);
  assert.match(householdMarkup(), /data-household-add>Add household member<\/button>\s*<button[^>]*data-household-roll>Roll survival/);
  assert.match(householdMarkup(), /Roll survival to advance the survivors’ skills/);
  rollPhase(record,year,'household',() => 20);
  assert.equal(actionsHidden('household'),true);
  assert.match(householdMarkup(), /Add household member[\s\S]*data-household-roll disabled[\s\S]*Roll advancement/);
  assert.equal(actionsHidden('family'),true);
  saveRollFields(year,'marriage',{ status:'Unwed', courtesy:'15' });
  rollPhase(record,year,'marriage',() => 3);
  assert.equal(actionsHidden('family'),false);
  rollPhase(record,year,'advancement',() => assert.fail('Automatic advancement'));
  assert.equal(actionsHidden('household'),false);
  assert.match(discordMessages(record,year).join(''), /### 7\. Household[\s\S]*Hunting improves to 13[\s\S]*### 8\. Family Rolls/);
});

test('Family Rolls uses the preceding year’s birth as a default and hides completed roll buttons', () => {
  const { record, year } = campaign();
  record.knight.marriage = 'Married';
  saveRollFields(year,'marriage',{ status:'Married', spouseBirth:'460' });
  rollPhase(record,year,'marriage',() => 10);
  const [birth] = year.phase.rolls.marriage.results;
  assert.equal(birth.hasBirth,true);
  delete birth.hasBirth; // Older saved results recorded the birth in the title.
  const next = beginYear(record,486,'yearly');
  const skippedYear = beginYear(record,487,'yearly');
  const family = () => guideStepMarkup(next,stepById('family'),record);
  assert.match(family(),/name="birthLastYear" checked/);
  assert.match(family(),/data-marriage-controls>/);
  assert.doesNotMatch(family(),/Marriage details|<details/);
  assert.equal(rollFields(record,skippedYear,'marriage').birthLastYear,undefined);
  assert.doesNotMatch(family(),/Marriage and children/);
  assert.doesNotMatch(family(),/Advancement|Roll household/);
  assert.match(family(),/Ask the GM about this year’s family event[\s\S]+id="family-marriage"[\s\S]+form="family-marriage">Roll pregnancy/);

  saveRollFields(next,'marriage',{ ...rollFields(record,next,'marriage'), spouseBirth:'460', birthLastYear:'' });
  assert.doesNotMatch(family(),/name="birthLastYear" checked/);
  rollPhase(record,next,'marriage',() => 5);
  assert.match(family(),/id="roll-marriage" form="family-marriage" disabled/);
  assert.match(family(),/data-marriage-controls hidden/);
  assert.match(family(),/No birth this year/);
  assert.doesNotMatch(family(),/Special circumstance ·/);
  assert.match(family(),/data-form="phase-entry" data-step="family">/);

  const unwedFamily = () => guideStepMarkup(skippedYear,stepById('family'),record);
  saveRollFields(skippedYear,'marriage',{ status:'Unwed' });
  assert.match(unwedFamily(),/name="courtesy" value=""/);
  setScore(record,'Courtesy',0);
  assert.match(unwedFamily(),/name="courtesy" value="0"/);
  setScore(record,'Courtesy',10);
  assert.match(unwedFamily(),/name="courtesy" value="10"/);
  assert.match(unwedFamily(),/data-marriage-help>/);
  rollPhase(record,skippedYear,'marriage',() => 5);
  setScore(record,'Courtesy',12);
  assert.match(unwedFamily(),/name="courtesy" value="10"/);
  assert.match(unwedFamily(),/data-marriage-help hidden/);
  assert.match(skippedYear.phase.rolls.marriage.results[0].title,/You have a bride!/);
  skippedYear.phase.rolls.marriage.results[0].title = 'You have a bride! Tell GM about the match';
  assert.match(unwedFamily(),/You have a bride!/);
});

test('Family Rolls reports special circumstances using the adjusted birth roll', () => {
  for (const [age, firstChild, face, expected] of [
    [30, false, 2, 'Report to the GM'],
    [30, true, 2, 'None'],
    [30, false, 18, 'None'],
    [30, true, 18, 'Report to the GM'],
    [35, true, 4, 'Report to the GM'],
    [35, true, 5, 'None']
  ]) {
    const { record, year } = campaign();
    saveRollFields(year,'marriage',{ status:'Married', spouseBirth:String(year.year - age),
      firstChild:firstChild ? 'on' : '' });
    const dice = [20, face];
    rollPhase(record,year,'marriage',(sides) => {
      assert.equal(sides,20);
      assert.ok(dice.length);
      return dice.shift();
    });
    assert.deepEqual(dice,[]);
    const expectedDetail = 'Special circumstance · ' + expected + ' (1d20 = ' + face +
      (firstChild ? ' + 1 = ' + (face + 1) : '') + ')';
    const family = () => guideStepMarkup(year,stepById('family'),record);
    assert.ok(family().includes(expectedDetail));
    assert.ok(discordMessages(record,year).join('\n').includes(expectedDetail));

    const [savedBirth] = year.phase.rolls.marriage.results;
    savedBirth.title = expected === 'None' ? 'Birth' : 'Birth · Tell the GM the result';
    savedBirth.detail = 'Age ' + age + ' · Pregnancy d20 rolled 20 · Birth d20 rolled ' + face +
      (firstChild ? ' + 1 = ' + (face + 1) : '');
    assert.ok(family().includes(expectedDetail));
  }
});

test('Family carries the first-child flag and the spouse’s birth year from older records', () => {
  const { record, year } = campaign();
  record.knight.marriage = 'Married';
  saveRollFields(year,'household',{ 'spouse:name':'Spouse', 'spouse:birth':'460', 'spouse:gender':'Female' });
  assert.equal(rollFields(record,year,'marriage').spouseBirth,'460');
  saveRollFields(year,'marriage',{ status:'Married', firstChild:'on' });
  rollPhase(record,year,'marriage',() => 5);
  const next = beginYear(record,486,'yearly');
  assert.match(guideStepMarkup(next,stepById('household'),record),/name="spouse:birth" value="460"/);
  assert.match(guideStepMarkup(next,stepById('family'),record),/name="spouseBirth" value="460"/);
  assert.match(guideStepMarkup(next,stepById('family'),record),/name="firstChild" checked/);
  const birthDice = [10,10];
  rollPhase(record,next,'marriage',() => birthDice.shift());
  const later = beginYear(record,487,'yearly');
  const saved = loadRecord({getItem:() => JSON.stringify(record)});
  assert.equal(rollFields(saved,saved.years[487],'marriage').spouseBirth,'460');
  const family = guideStepMarkup(later,stepById('family'),record);
  assert.match(family,/name="birthLastYear" checked/);
  assert.doesNotMatch(family,/name="firstChild" checked/);
});

test('a spouse death in an older save still prevents subsequent pregnancy rolls', () => {
  const { record, year } = campaign();
  record.knight.marriage = 'Married';
  saveRollFields(year,'marriage',{ status:'Married', spouseBirth:'460' });
  saveRollFields(year,'household',{ 'spouse:name':'Spouse', 'spouse:birth':'460', 'spouse:gender':'Female' });
  year.phase.rolls.household.results = [{ id:'spouse', signature:'[485,"460","Female",false,false]',
    title:'Dies', detail:'Age 25 · d20 rolled 1, then 8', died:true }];
  saveHouseholdFields(record,year,{ 'a:name':'Elain', 'a:birth':'465', 'a:gender':'Female' });
  rollPhase(record,year,'household',() => 20);
  assert.equal(phaseRollResults(record,year,'household').length,1);
  assert.equal(isPhaseRollPending(record,year,'marriage'),false);
  const next = beginYear(record,486,'yearly');
  const saved = loadRecord({getItem:() => JSON.stringify(record)});
  assert.equal(householdFields(saved,saved.years[486])['spouse:name'],undefined);
  assert.equal(saved.years[485].phase.rolls.household.results.find(({ id }) => id === 'spouse').died,true);
  assert.match(guideStepMarkup(next,stepById('family'),record),/Your spouse is deceased/);
  assert.equal(isPhaseRollPending(record,next,'marriage'),false);
});

test('spouse gender can be changed on the Knight Sheet and controls pregnancy eligibility', () => {
  const { record, year } = campaign();
  record.knight.marriage = 'Married';
  assert.match(knightSheet(record), /name="spouse:gender"[^>]*><option value="Female" selected/);
  updateIdentity(record,'spouseGender','Male');
  const saved = loadRecord({getItem:() => JSON.stringify(record)});
  const savedYear = saved.years[year.year];
  assert.match(knightSheet(saved), /name="spouse:gender"[^>]*>.*<option value="Male" selected/);
  assert.match(guideStepMarkup(savedYear,stepById('household'),saved), /name="spouse:gender".*<option value="Male" selected/);
  assert.match(guideStepMarkup(savedYear,stepById('family'),saved), /roll-marriage[^>]*disabled/);
  assert.equal(isPhaseRollPending(saved,savedYear,'marriage'),false);
  updateIdentity(saved,'spouseGender','Female');
  assert.equal(isPhaseRollPending(saved,savedYear,'marriage'),true);
});

test('spouse skills advance and carry forward without a survival roll', () => {
  const { record, year } = campaign();
  record.knight.marriage = 'Married';
  saveHouseholdFields(record,year,{
    ...householdFields(record,year), 'spouse:name':'Bran', 'spouse:birth':'461',
    'spouse:skill:ride:label':'Horsemanship', 'spouse:skill:ride:value':'12'
  });
  const markup = guideStepMarkup(year,stepById('household'),record);
  assert.match(markup,/Spouse · Bran · female · age 24/);
  assert.match(markup,/name="spouse:name" value="Bran"/);
  assert.match(markup,/data-person="spouse">[\s\S]*data-household-skill-add>Add skill/);
  assert.equal(isPhaseRollPending(record,year,'household'),false);
  assert.equal(isPhaseRollPending(record,year,'advancement'),true);
  rollPhase(record,year,'advancement',() => assert.fail('Horsemanship increases automatically'));
  assert.equal(phaseRollResults(record,year,'advancement')[0].name,'Bran');

  const next = beginYear(record,486,'yearly');
  const fields = householdFields(record,next);
  assert.equal(fields['spouse:name'],'Bran');
  assert.equal(fields['spouse:birth'],'461');
  assert.equal(fields['spouse:skill:ride:value'],'13');
  delete fields['spouse:skill:ride:label'];
  delete fields['spouse:skill:ride:value'];
  saveHouseholdFields(record,next,fields);
  assert.equal(householdFields(record,next)['spouse:skill:ride:value'],undefined);
  assert.equal(householdFields(record,beginYear(record,487,'yearly'))['spouse:skill:ride:value'],undefined);
});

test('Family Rolls updates the spouse’s age in the birth-year label while editing', () => {
  const { record, year } = campaign();
  saveRollFields(year,'marriage',{ status:'Married', spouseBirth:'441' });
  assert.match(guideStepMarkup(year,stepById('family'),record), /Spouse’s birth year \(44 years old\)<\/span>/);

  const label = { textContent:'Spouse’s birth year (44 years old)' };
  const error = { hidden:true };
  const output = { innerHTML:'' };
  const field = {
    name:'spouseBirth', type:'number', labels:[{ querySelector:() => label }],
    form:{
      dataset:{ roll:'marriage' }, elements:{ namedItem:() => null },
      querySelector:(selector) => selector === '[data-form-error]' ? error : output
    }
  };
  for (const [value, suffix] of [['385',' (100 years old)'], ['285',' (200 years old)'], ['284',''],
    ['484',' (1 year old)'], ['486',''], ['','']]) {
    field.value = value;
    updatePhaseRollField(record,year,field);
    assert.equal(label.textContent,'Spouse’s birth year' + suffix);
  }
});

test('calculated ages above 200 are omitted from play, the Knight Sheet, and saved roll summaries', () => {
  assert.equal(agingBirthLabel('286', 485), 'Birth year (199 years old)');
  assert.equal(agingBirthLabel('285', 485), 'Birth year');
  assert.equal(agingBirthLabel('', 485), 'Birth year');
  const { record, year } = campaign();
  record.knight.birthYear = 284;
  saveHouseholdFields(record,year,{
    'a:name':'Bran', 'a:birth':'284', 'a:gender':'Male',
    'b:name':'Elain', 'b:birth':'285', 'b:gender':'Female'
  });
  saveRollFields(year,'marriage',{ status:'Married', spouseBirth:'284' });
  const play = (step) => guideStepMarkup(year,stepById(step),record);
  assert.doesNotMatch(play('aging'),/age is 201/);
  assert.equal(isPhaseRollPending(record,year,'aging'),true);
  assert.doesNotMatch(knightSheet(record),/Age 201/i);
  assert.match(play('household'),/Elain · female · age 200/);
  assert.doesNotMatch(play('household'),/age 201/i);
  record.knight.birthYear = 285;
  assert.match(play('aging'),/age is 200/);
  assert.match(knightSheet(record),/Age 200 in 485/);

  rollPhase(record,year,'household',() => 5);
  rollPhase(record,year,'marriage',() => 20);
  assert.doesNotMatch(play('household') + play('family'),/age 201|201 years old/i);
  assert.match(play('family'),/No birth this year/);
  for (const group of ['household', 'marriage']) {
    const [result] = year.phase.rolls[group].results;
    assert.doesNotMatch(result.detail,/Age 201/);
    result.detail = 'Age 201 · ' + result.detail;
  }
  assert.doesNotMatch(play('household') + play('family') + discordMessages(record,year).join(''),/Age 201/);
});

test('Family rolls an Affair once per year and offers it again until the affair ends', () => {
  const { record, year, resolve } = campaign();
  const [group] = year.groups;
  group.id = group.chapters[0].id = '46';
  const family = (currentYear) => guideStepMarkup(currentYear, stepById('family'), record);
  assert.doesNotMatch(family(year), /<h2>Affair<\/h2>/);
  const rolls = tables['46'].variants.Unwed.abilities.map((name) => ({ name, value:10, modifier:0, die:5 }));
  resolve(0, 0, { variant:'Unwed', rolls });
  assert.equal(group.chapters.length, 1);
  assert.equal(totals(record).glory, 500);
  saveHouseholdFields(record, year, { 'a:name':'Elain', 'a:birth':'465', 'a:gender':'Female' });
  assert.match(family(year), /id="family-marriage"[\s\S]*<h2>Affair<\/h2>/);
  assert.match(family(year), /1–2<\/th><td>Gain a Luck roll, report to the GM\./);

  const roll = (currentYear, face) => rollPhase(record, currentYear, 'affair', (sides) => {
    assert.equal(sides, 6);
    return face;
  });
  roll(year, 2);
  rollPhase(record, year, 'affair', () => assert.fail('Do not roll again in the same year'));
  assert.match(family(year), /disabled>Roll Affair/);
  assert.match(discordMessages(record, year).join(''), /Gain a Luck roll, report to the GM\. · 1d6 = 2/);

  const next = beginYear(record, 486, 'yearly');
  assert.match(family(next), /type="submit">Roll Affair/);
  roll(next, 4);
  assert.equal(phaseRollResults(record, next, 'affair')[0].title, 'Affair continues');
  const last = beginYear(record, 488, 'yearly');
  roll(last, 5);
  assert.doesNotMatch(family(last), /<h2>Affair<\/h2>|Roll Affair/);
  assert.match(family(last), /Affair ends/);

  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  const later = beginYear(restored, 489, 'yearly');
  assert.equal(phaseRollResults(restored, restored.years[488], 'affair')[0].title, 'Affair ends');
  assert.doesNotMatch(guideStepMarkup(later, stepById('family'), restored), /<h2>Affair<\/h2>|Roll Affair/);
  assert.equal(referenceView('affair-year'), referenceView());
});

test('each shared household skill advances independently and only once per year', () => {
  const { record, year } = campaign();
  saveHouseholdFields(record,year,{
    'a:name':'Elain', 'a:birth':'465', 'a:gender':'Female',
    'a:skill:hunt:label':'Hunting', 'a:skill:hunt:value':'12',
    'a:skill:ride:label':'Horsemanship', 'a:skill:ride:value':'17',
    'a:skill:aid:label':'First Aid', 'a:skill:aid:value':'20'
  });
  saveRollFields(year,'advancement',{ 'a:skill':'Legacy skill', 'a:score':'10' });
  const play = () => guideStepMarkup(year,stepById('household'),record);
  assert.throws(() => rollPhase(record,year,'advancement'),/Roll survival before advancing/);
  rollPhase(record,year,'household',() => 20);
  assert.match(play(),/name="a:skill:hunt:value" value="12"/);
  assert.match(play(),/<div[^>]*data-household-advancement>[\s\S]*?<div data-person="a">/);
  assert.doesNotMatch(play(),/Legacy skill/);

  const dice = [];
  rollPhase(record,year,'advancement',(sides) => {
    dice.push(sides);
    return sides === 6 ? 5 : 20;
  });
  assert.deepEqual(dice,[6,20]);
  assert.deepEqual(householdSkills(householdFields(record,year),'a').map(({ value }) => value),['13','17','21']);
  assert.match(knightSheet(record),/name="a:skill:aid:value" value="21"/);
  assert.match(play(),/First Aid improves to 21/);
  assert.doesNotMatch(play(),/name="a:skill:aid:value"/);
  assert.match(play(),/data-roll-actions>\s*<button[^>]*disabled>Roll advancement/);
  assert.match(play(),/data-household-skill-add>Add skill/);

  saveHouseholdFields(record,year,{
    ...householdFields(record,year), 'a:skill:new:label':'Awareness', 'a:skill:new:value':'2'
  });
  assert.match(play(),/<div[^>]*data-household-advancement>[\s\S]*?name="a:skill:new:value"/);
  rollPhase(record,year,'advancement',() => assert.fail('Only the new skill advances, automatically'));
  assert.deepEqual(householdSkills(householdFields(record,year),'a').map(({ value }) => value),['13','17','21','3']);
});

test('experience validates the whole batch and applies each event ability once', () => {
  const { record, year, resolve } = campaign();
  resolve(0,0,{faces:[1]});
  resolve(0,1,{faces:[17]},{checks:['Awareness','Awareness','Merciful','Honor']});
  const [skill, trait, passion] = experienceChecks(year);
  assert.deepEqual([skill.kind, trait.kind, passion.kind], ['Skill','Trait','Passion']);
  assert.equal(skill.sources.length, 2);
  setScore(record,'Awareness',10);
  setScore(record,'Merciful',0);
  const experienceMarkup = () => guideStepMarkup(year,stepById('experience'),record);
  assert.match(experienceMarkup(), /aria-label="Current score for Awareness"[^>]*value="10"/);
  assert.match(experienceMarkup(), /aria-label="Current score for Merciful"[^>]*value="0"/);
  assert.match(experienceMarkup(), /aria-label="Current score for Honor"[^>]*value=""/);
  saveRollFields(year,'experience',{ [skill.id]:'10', [trait.id]:'20', [passion.id]:'-1' });
  assert.throws(() => rollPhase(record,year,'experience',() => assert.fail('Unexpected die')), /Honor/);
  assert.deepEqual(phaseRollResults(record,year,'experience'),[]);

  saveRollFields(year,'experience',{ [trait.id]:'20', [passion.id]:'12' });
  const faces = [11,20,12];
  rollPhase(record,year,'experience',() => faces.shift());
  assert.deepEqual({ ...totals(record).abilities }, { Awareness:11, Merciful:21, Honor:12 });
  assert.match(experienceMarkup(), /aria-label="Current score for Awareness"[^>]*value="10"/);
  assert.deepEqual(phaseRollResults(record,year,'experience').map(({ increase }) => increase), [1,1,0]);
  assert.equal(discordMessages(record,year)[0].split('\n\n').at(-1), [
    '### 2. Experience Rolls',
    '• Awareness 10, 1d20 = 11 · **Success**',
    '• Merciful 20, 1d20 = 20 · **Success**',
    '• Honor 12, 1d20 = 12 · No improvement'
  ].join('\n'));
  rollPhase(record,year,'experience',() => assert.fail('Unexpected repeat die'));
  assert.equal(totals(record).abilities.Awareness,11);

  resolve(0,1,{faces:[17]},{checks:['Merciful','Honor']});
  assert.equal(totals(record).abilities.Awareness,10);
  assert.equal(phaseRollResults(record,year,'experience').length,2);
});

test('manual marks and event awards share one locked roll per ability and year', () => {
  const { record, year, resolve } = campaign('missed');
  addCustomAbility(record,{ name:'Steadfast', kind:'Trait', score:'8' });
  addCustomAbility(record,{ name:'Woodcraft', kind:'Skill', score:'10' });
  assert.throws(() => addCustomAbility(record,{ name:'woodcraft', kind:'Trait', score:'4' }),/already/);

  savePhaseEntry(year,{ id:'experience', note:'Keep this note.', complete:true });
  selectPhaseStep(year,'aging');
  assert.equal(updatePendingCheck(record,'Steadfast',true),true);
  assert.equal(updatePendingCheck(record,'Steadfast',false),true);
  assert.equal(updatePendingCheck(record,'Woodcraft',true),true);
  assert.deepEqual(phaseEntry(year,'experience'),{ note:'Keep this note.', complete:false });
  assert.equal(currentPhaseStep(year).id,'aging');
  resolve(0,0,{ faces:[1] },{ checks:['woodcraft'] });
  resolve(1,0,{ faces:[1] },{ checks:['Awareness'] });
  assert.equal(updatePendingCheck(record,'Woodcraft',false),false);
  assert.equal(updatePendingCheck(record,'Awareness',false),false);
  assert.match(knightSheet(record),/data-pending="Woodcraft"[^>]* checked disabled/);
  assert.match(knightSheet(record),/data-pending="Awareness"[^>]* checked disabled/);
  assert.deepEqual(experienceChecks(year).map(({ name, sources }) => [name, sources.length]),[['Woodcraft',2],['Awareness',1]]);

  const loaded = importKnightRecord(JSON.stringify(record));
  const savedYear = loaded.years[485];
  assert.equal(loaded.knight.customAbilities.Steadfast,'Trait');
  rollPhase(loaded,savedYear,'experience',() => 20);
  assert.equal(totals(loaded).abilities.Woodcraft,11);
  assert.equal(updatePendingCheck(loaded,'Steadfast',true),true);
  const markup = guideStepMarkup(savedYear,stepById('experience'),loaded);
  assert.match(markup,/aria-label="Current score for Woodcraft"[^>]* disabled/);
  assert.match(markup,/aria-label="Current score for Steadfast"[^>]*value="8"/);
  setScore(loaded,'Awareness',10);
  let rolls = 0;
  rollPhase(loaded,savedYear,'experience',() => { rolls++; return 20; });
  assert.equal(rolls,2);
  assert.deepEqual({ ...totals(loaded).abilities },{ Steadfast:9, Woodcraft:11, Awareness:11 });
  assert.equal(updatePendingCheck(loaded,'Steadfast',false),false);

  const next = beginYear(loaded,486,'yearly');
  assert.match(knightSheet(loaded),/data-pending="Steadfast"[^>]*aria-label="[^"]+">/);
  assert.deepEqual(experienceChecks(next),[]);
});

test('recording a previously unknown attribute alongside a table consequence applies the loss once', () => {
  const { record, year } = campaign();
  year.groups[0].chapters.push({ id:'7', context:{}, remaining:[], idempotencyKey:crypto.randomUUID() });
  year.cursor = [0,1];
  const action = {
    record, year, scope:{}, detail:{
      action:'resolve', submission:{faces:[3]}, resolution:{}, scores:[{ name:'DEX', value:13 }]
    }
  };
  applyChapterAction(action);
  applyChapterAction(action);
  assert.equal(totals(record).abilities.DEX,12);
  assert.equal(records(record).filter(({ label }) => label === 'DEX').length,1);
});

test('a fatal aging roll updates the knight sheet and recap once the affected score is known', () => {
  const { record, year } = campaign();
  record.knight.birthYear = 450;
  setScore(record, 'Awareness', 0);
  setScore(record, 'HP', 0);
  assert.equal(totals(record).death, undefined);

  setScore(record, 'STR', 14);
  const dice = [2, 2, 2, 3];
  rollPhase(record, year, 'aging', () => dice.shift());
  assert.equal(totals(record).death, undefined);
  const aging = guideStepMarkup(year, stepById('aging'), record);
  assert.match(aging, /DEX before aging<\/strong>\s*<input[^>]*name="DEX"[^>]+form="phase-entry-aging" required/);
  assert.match(aging, /<strong>STR<\/strong>\s*<span>14 → 13<\/span>/);
  assert.doesNotMatch(aging, /name="STR"|<details/);
  assert.match(aging, /id="phase-entry-aging"[^>]+data-step="aging"/);
  assert.doesNotMatch(aging, /Save attribute scores/);

  saveAgingScores(record, year, { DEX:'1' });
  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  const restoredYear = restored.years[485];
  assert.equal(totals(restored).death.year, 485);
  const restoredAging = guideStepMarkup(restoredYear, stepById('aging'), restored);
  assert.match(restoredAging, /The knight dies/);
  assert.match(restoredAging, /<strong>DEX<\/strong>\s*<span>1 → 0<\/span>/);
  assert.doesNotMatch(restoredAging, /name="DEX"/);
  assert.match(knightSheet(restored), /Deceased · Dexterity reached 0 in 485/);
  assert.match(knightSheet(restored), /data-sheet-score="DEX" value="0"/);
  assert.match(discordMessages(restored, restoredYear).join(''), /The knight dies/);

  setScore(restored, 'DEX', 1);
  assert.equal(totals(restored).death, undefined);
  assert.doesNotMatch(phaseRollResults(restored, restoredYear, 'aging')[0].title, /The knight dies/);
});

test('event aging rolls stack, persist, and are reversed when an event result changes', () => {
  const { record, year } = campaign();
  record.knight.birthYear = 451;
  setScore(record, 'DEX', 12);
  const chapter = year.groups[0].chapters[0];
  year.groups = ['7', '8'].map((id) => ({ id, chapters:[{ ...chapter, id, idempotencyKey:crypto.randomUUID() }] }));
  const resolve = (group, face) => {
    year.cursor = [group, 0];
    applyChapterAction({ record, year, detail:{ action:'resolve', submission:{ faces:[face] }, resolution:{} } });
    assert.equal(year.groups[group].chapters.length, 1);
  };

  savePhaseEntry(year, { id:'aging', complete:true, note:'Aging note' });
  selectPhaseStep(year, 'events');
  resolve(0, 6);
  resolve(1, 6);
  assert.deepEqual(phaseEntry(year, 'aging'), { complete:false, note:'Aging note' });
  assert.equal(currentPhaseStep(year).id, 'events');
  assert.match(guideStepMarkup(year, stepById('aging'), record), /Events added 2 extra aging rolls/);
  const dice = [2, 3, 2, 2, 3, 2];
  rollPhase(record, year, 'aging', () => dice.shift());
  assert.equal(phaseRollResults(record, year, 'aging').length, 2);
  assert.equal(totals(record).abilities.DEX, 10);
  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  rollPhase(restored, restored.years[485], 'aging', () => assert.fail('Do not repeat saved rolls'));
  assert.equal(totals(restored).abilities.DEX, 10);

  resolve(0, 1);
  assert.equal(totals(record).abilities.DEX, 11);
  resolve(0, 6);
  record.knight.birthYear = 450;
  const remaining = [2, 3, 2, 2, 3, 2];
  rollPhase(record, year, 'aging', () => remaining.shift());
  assert.equal(phaseRollResults(record, year, 'aging').length, 3);
  assert.equal(totals(record).abilities.DEX, 9);
  assert.equal(referenceView('age'), referenceView());
});

test('a loss at any stage of Victory adds one aging roll instead of opening Aging roll', () => {
  const starts = [['32', 'Begin the quest'], ['victory-skirmish', 'Continue'], ['victory-hideout', 'Continue']];
  for (const [id, key] of starts) {
    const { record, year, resolve } = campaign();
    record.knight.birthYear = 451;
    const [group] = year.groups;
    group.chapters[0].id = id;
    if (id === '32') group.chapters[0].step = 'quest';
    resolve(0, 0, { key });
    const contest = group.chapters[1];
    const rolls = tables[contest.id].abilities.map((name) => ({ name, value:10, modifier:0, die:15 }));
    const result = resolve(0, 1, { rolls });
    assert.equal(result.effects.filter(({ kind }) => kind === 'Aging Roll').length, 1);
    assert.notEqual(group.chapters[2]?.id, 'age');
  }
});

test('birth years drive aging and household rolls, and the next year carries survivors', () => {
  const { record, year } = campaign();
  record.knight.birthYear = 451;
  assert.equal(ageInYear(record.knight.birthYear,year.year),34);
  rollPhase(record,year,'aging',() => assert.fail('No aging roll at 34'));
  record.knight.birthYear = 450;
  setScore(record,'SIZ',12);
  const aging = [1,1,1,1,6,6];
  rollPhase(record,year,'aging',() => aging.shift());
  assert.equal(totals(record).abilities.SIZ,10);
  record.knight.birthYear = 449;
  rollPhase(record,year,'aging',() => assert.fail('No repeat roll after a birth year correction'));
  assert.equal(totals(record).abilities.SIZ,10);

  saveRollFields(year,'household',{
    'a:name':'Gareth','a:birth':'485','a:gender':'Male',
    'b:name':'Elain','b:birth':'465','b:gender':'Female'
  });
  const householdStep = stepById('household');
  const roster = guideStepMarkup(year,householdStep,record);
  assert.deepEqual([...roster.matchAll(/<details[^>]*name="household-people" data-person="([^"]+)"/g)].map(([, id]) => id), ['a','b']);
  assert.match(roster, /<details open>\s*<summary><h2>Roster<\/h2>/);
  assert.match(roster, /<details>\s*<summary><h2>Advancement<\/h2>/);
  assert.match(roster,/data-household-add>Add household member/);
  assert.match(roster,/>Roll survival<\/button>/);
  const fate = [1,20];
  rollPhase(record,year,'household',() => fate.shift());
  assert.deepEqual(phaseRollResults(record,year,'household').map(({ died }) => died), [true,false]);
  saveHouseholdFields(record,year,{
    ...householdFields(record,year), 'b:skill:hunting:label':'Hunting', 'b:skill:hunting:value':'15'
  });
  assert.deepEqual(phaseRollResults(record,year,'household').map(({ died }) => died), [true,false]);
  rollPhase(record,year,'advancement',(die) => { assert.equal(die,6); return 6; });
  assert.match(phaseRollResults(record,year,'advancement')[0].title,/Hunting improves to 16/);

  const next = beginYear(record,486,'yearly');
  assert.equal(ageInYear(record.knight.birthYear,next.year),37);
  assert.deepEqual(rollFields(record,next,'household'),{
    'b:name':'Elain','b:birth':'465','b:gender':'Female','b:skill:hunting:label':'Hunting','b:skill:hunting:value':'16'
  });
  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  assert.equal(totals(restored).abilities.SIZ,10);
  assert.equal(phaseRollResults(restored,restored.years[485],'household').length,2);
  const results = guideStepMarkup(restored.years[485],householdStep,restored);
  assert.match(results,/Gareth · Dies/);
  assert.match(results,/Elain · Survives/);
  assert.match(results,/data-household-add/);
  assert.match(results,/data-household-roll disabled/);
  assert.doesNotMatch(results,/<legend>Gareth<\/legend>/);
  const nextRoster = guideStepMarkup(restored.years[486],householdStep,restored);
  assert.match(nextRoster,/value="Elain"/);
  assert.doesNotMatch(nextRoster,/Gareth/);
});

test('the Knight Sheet shows the starting household and a saved empty year stops carryover', () => {
  const record = blankRecord();
  record.knight = createKnight({ firstName:'Gawain', title:'Sir', status:'Knight' });
  const startingHousehold = { 'a:name':'Elain & Bran', 'a:birth':'465', 'a:gender':'Female', 'a:skills':'Hunting\r\n\r\nFirst Aid' };
  saveHouseholdFields(record,null,startingHousehold);

  const restored = loadRecord({ getItem:() => JSON.stringify(record) });
  const markup = knightSheet(restored);
  assert.match(markup,/id="knight-abilities"[\s\S]+id="knight-household"[\s\S]+id="knight-history"/);
  assert.match(markup,/Elain &amp; Bran/);
  assert.match(markup,/name="a:skill:legacy-0:label" value="Hunting"/);
  assert.match(markup,/name="a:skill:legacy-0:value" value=""/);
  assert.match(markup,/name="a:skill:legacy-2:label" value="First Aid"/);

  const first = beginYear(restored,485,'yearly');
  const fields = rollFields(restored,first,'household');
  assert.deepEqual(householdSkills(fields,'a').map(({ name, value }) => [name, value]),[['Hunting',''],['First Aid','']]);
  assert.equal(Object.hasOwn(fields,'a:skills'),false);
  saveHouseholdFields(restored,first,{});
  const next = beginYear(restored,486,'yearly');
  assert.deepEqual(rollFields(restored,next,'household'),{});
});


test('the reference grids group Yearly Events and Summer Solo with their numbered tables', () => {
  const page = referenceView();
  const buttons = [...page.matchAll(/data-reference="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
  const references = Object.values(tables).filter(({helper}) => !helper);
  assert.equal(buttons.length,references.length);
  const labels = new Map(buttons.map(([,id,label]) => [id,label]));
  assert.equal(labels.size,references.length);
  assert.match(labels.get('34'),/data-motif="wheel"[^>]*><\/span>\s*<span[^>]*><span>Good Fortune<\/span><span[^>]*>Table 34/);
  assert.match(labels.get('yearly'),/data-motif="wheel"[^>]*><\/span>\s*<span[^>]*><span>Yearly Events<\/span><span[^>]*>Events<\/span><\/span>\s*$/);
  assert.match(labels.get('summer'),/<span>Summer Solo<\/span><span[^>]*>Solo<\/span>/);

  const numbered = references.filter(({id}) => /^\d+$/.test(id)).map(({id}) => id).sort((a,b) => Number(a) - Number(b));
  const groups = [...page.matchAll(/<table-grid>([\s\S]*?)<\/table-grid>/g)].map(([, grid]) =>
    [...grid.matchAll(/data-reference="([^"]+)"/g)].map(([, id]) => id));
  assert.deepEqual(groups, [['yearly', ...numbered.filter((id) => Number(id) >= 34)], ['summer', ...numbered.filter((id) => Number(id) <= 32)]]);
  assert.doesNotMatch(page,/id="reference-detail"/);
  assert.equal(referenceView('missing'),page);
  assert.equal(referenceView('kin'),page);
  assert.equal(referenceView('kin-survival'),page);
});

test('opening a reference shows its details and navigates in the same order as the grid', () => {
  const paging = { showPaging:true };
  const detail = referenceView('34', paging);
  assert.doesNotMatch(detail,/id="reference-grid"/);
  assert.match(detail,/id="reference-title" tabindex="-1">Good Fortune/);
  assert.match(referenceView('3'),/<p class="kicker">Table 3<\/p>/);
  assert.match(detail,/href="#tables\/yearly" aria-label="Previous table, Yearly Events"/);
  assert.match(detail,/href="#tables\/35" aria-label="Next table, Friend"/);
  assert.match(detail,/<nav[^>]*aria-label="Table paging"[^>]*>\s*<a[^>]*>[\s\S]*?<\/a>\s*<p class="kicker">Table 34<\/p>\s*<a/);
  assert.match(detail,/data-action="back-from-reference" aria-label="Back" title="Back">\s*<svg/);
  assert.match(detail,/Report to the GM for a Luck roll\./);
  assert.equal(referenceView('luck'), referenceView());
  assert.match(referenceView('1', paging),/href="#tables\/summer" aria-label="Previous table, Summer Solo"/);
  assert.match(referenceView('yearly', paging),/href="#tables\/34" aria-label="Next table, Good Fortune"/);
  assert.match(referenceView('yearly', paging),/href="#tables\/32" aria-label="Previous table, Victory"/);
  assert.match(referenceView('52', paging),/href="#tables\/summer" aria-label="Next table, Summer Solo"/);
  assert.match(referenceView('yearly'),/<p class="kicker">Table Yearly<\/p>/);
  assert.match(referenceView('yearly', paging),/<\/a>\s*<p class="kicker">Table Yearly<\/p>\s*<a/);
  assert.match(referenceView('summer', paging),/<\/a>\s*<p class="kicker">Table Solo<\/p>\s*<a/);
  assert.doesNotMatch(referenceView('34'),/data-reference-page/);
  assert.match(referenceView('34'),/data-action="back-from-reference" aria-label="Back" title="Back">\s*<svg/);
  assert.match(referenceView('manor'),/data-index-reference="22"/);
});

test('references link each follow-up to its table or section', () => {
  const loot = referenceView('9');
  assert.match(loot,/id="tables\/9\/bonus" tabindex="-1">Bonus<\/h3>/);
  assert.match(loot,/Follow <a href="#tables\/9\/bonus">bonus<\/a>, <a href="#tables\/9\/bonus">bonus<\/a>/);
  assert.match(referenceView('10'),/Follow <a href="#tables\/5">Generic<\/a>, <a href="#tables\/43">Proposal<\/a>/);
});

test('page covers use distinct folio artwork for navigation, phase steps, and table topics', () => {
  const { record, year } = campaign();
  const empty = blankRecord();
  const pages = [setupView(empty), setupView(empty, 'knight'), phaseReference(year), referenceView(),
    eventRecap(year), yearRecap(record,year), ...phaseSteps.slice(1).map((step) => guideStepMarkup(year, step)),
    ...Object.values(tables).filter(({ retired }) => !retired).map(({ id }) => referenceView(id))];

  const artworks = pages.map((markup) => {
    const cover = markup.match(/<page-cover data-ornaments="([a-z ]+)">/);
    assert.ok(cover, markup.match(/<h1[^>]*>([^<]+)/)?.[1]);
    return cover[1];
  });
  assert.equal(new Set(artworks).size, pages.length);
  assert.match(setupView(record), /data-ornaments="stag"/);
});
