import { REGULAR_AGING_AGE } from './campaign-options.mjs';

export const EVENT_STEP = 'events';
export const RECAP_STEP = 'recap';

export const phaseSteps = [
  {
    id:EVENT_STEP, number:1, title:'Solo Scenarios & Yearly Events', short:'Events & solos', pages:'1',
    sections:[
      { text:'If you missed the year’s adventures, roll 1d6 on Summer Solo and follow the result. Then roll 1d20 for your Yearly Event. If you attended, start with the Yearly Event. Ask the GM when a result needs a ruling, and report what happened.' },
    ]
  },
  {
    id:'experience', number:2, title:'Experience Rolls', short:'Experience', pages:'1',
    sections:[
      { text:'Roll a d20 for each checked ability, including those from step 1. Add 1 if the die exceeds the current score, or if you roll a natural 20.' },
    ]
  },
  {
    id:'aging', number:3, title:'Aging Your Knight', short:'Aging your knight', pages:'1–2',
    sections:[
      { text:`At age ${REGULAR_AGING_AGE} or older, roll 2d6 to find how many attribute rolls to make, if any. Roll 1d6 for each, and subtract 1 for every attribute rolled, including repeated hits.` },
      { text:'Make extra aging rolls from yearly events here, regardless of age.' },
      { tables:['agingCount','agingLoss'] },
      { text:'The knight becomes bedridden if any attribute drops to 3 or below. If any attribute reaches 0, the knight dies.' },
    ]
  },
  {
    id:'training', number:4, title:'Training & Practice', short:'Training', pages:'3',
    sections:[
      { text:'Choose one training option.', list:[
        'Distribute 1d6+1 points among Skills, to a maximum of 15 per Skill.',
        'Raise one Skill by 1, to a maximum of 20.',
        'Raise one Attribute, Trait, or Passion by 1.'
      ] },
      { text:'Traits cap at 19 and Passions at 20. Attributes follow cultural maximums. SIZ cannot increase after age 21, and Attributes cannot increase after age 35.' }
    ]
  },
  {
    id:'glory', number:5, title:'Calculate Glory', short:'Glory', pages:'3',
    sections:[
      { text:'Add Glory from play, solos, and the manor. Add the full scores of famous Traits and Passions rated 16 or higher, applicable religious or chivalric bonuses, and 1 Glory per £ spent on conspicuous consumption. Update your character sheet.' }
    ]
  },
  {
    id:'bonuses', number:6, title:'Glory Bonuses', short:'Glory bonuses', pages:'3',
    sections:[
      { text:'If your Glory passed a 1,000-point threshold this year, immediately add 1 to an Attribute, Trait, Passion, or Skill of your choice.' },
      { text: 'This point ignores any of the caps described in step 4.'}
    ]
  },
  {
    id:'household', number:7, title:'Household', short:'Household', pages:'1–3',
    sections:[
      { title:'Survival', text: 'Tell the GM if your squire is 21 or older.' },
      { text: 'Roll 1d20 for each employee outside the family. Use the Women column only for married women aged 15–40 who are not player-knights’ wives.' },
      { tables:['survival'] },
      { title:'Advancement', text:'Raise each key skill and Passion below 15 by 1. For scores of 15–19, increase by 1 on a natural 6 on 1d6. For scores of 20 or more, increase by 1 on a natural 20 on 1d20.' }
    ]
  },
  {
    id:'family', number:8, title:'Family Rolls', short:'Family', pages:'2–3',
    sections:[
      { title:'Unwed', text:'Test Loyalty (Lords) for permission to marry. Success lets you marry a commoner with a £1d6 dowry and 10 Glory. To seek a better match, test Courtesy and tell the GM if you succeed.' },
      { title:'Married', text:'Roll 1d20 for pregnancy. Subtract 1 for each year the mother is over 30, and subtract 10 if she gave birth last year. A total of 8 or more means a birth. Roll another 1d20 for a special circumstance, adding 1 for the first child. Tell the GM if the result is below 3, above 18, or at most the mother’s age minus 30.' },
      { title:'Family event', text:'Ask the GM what has happened among your family and connections.' }
    ]
  },
  {
    id:'economy', number:9, title:'Economy', short:'Economy', pages:'2',
    sections:[
      { text:'Total the year’s income and losses and update your Roll20 character sheet. Tell the GM if you want to build something or hire someone.' }
    ]
  },

];

export const phaseTables = {
  affair:{
    headings:['1d6','Result'],
    rows:[['1–2','Gain a Luck roll, report to the GM.'], ['3–4','Affair continues'], ['5–6','Affair ends']]
  },
  agingCount:{
    headings:['2d6','Attributes affected'],
    rows:[['2 or 12','4'],['3 or 11','3'],['4 or 10','2'],['5 or 9','1'],['6–8','0']]
  },
  agingLoss:{
    headings:['1d6','Attribute reduced'],
    rows:[['1','SIZ'],['2','DEX'],['3','STR'],['4','CON'],['5','APP'],['6','No loss']]
  },
  survival:{
    headings:['Group','First d20','Second d20, if needed'],
    rows:[
      ['Infant (0–1)','1–2 death, 3–20 safe','—'],
      ['Child (1–21)','1 roll again, 2–20 safe','1–5 death, 6–20 safe'],
      ['Women (15–40)','1–2 roll again, 3–13 safe, 14–20 safe with a birth','1–10 death, 11–20 safe'],
      ['Adult (21–45)','1 roll again, 2–20 safe','1–10 death, 11–20 safe'],
      ['Elder (46–65)','1 death, 2–20 safe','—'],
      ['Very old (65+)','1–4 death, 5–20 safe','—']
    ]
  }
};

export const playSteps = [...phaseSteps, { id:RECAP_STEP, title:'Year Recap', short:'Year recap' }];

export function stepById(idStr) {
  return playSteps.find(({ id }) => id === idStr);
}

export function currentPhaseStep(yearObj) {
  return stepById(yearObj.phase?.active) || stepById(EVENT_STEP);
}

export function phaseEntry(yearObj, idStr) {
  return yearObj?.phase?.entries?.[idStr] || { note:'', complete:false };
}

export function phaseProgress(yearObj) {
  return phaseSteps.filter(({ id }) => phaseEntry(yearObj, id).complete).length;
}

export function selectPhaseStep(yearObj, idStr) {
  if (!stepById(idStr)) throw new Error('Choose a Winter Phase step.');
  yearObj.phase ??= { entries:{} };
  yearObj.phase.active = idStr;
}

export function savePhaseEntry(yearObj, { id, note, complete }) {
  selectPhaseStep(yearObj, id);
  yearObj.phase.entries ??= {};
  yearObj.phase.entries[id] = { note:note.trim().slice(0, 3000), complete };
}

export function followingPhaseStep(idStr) {
  const index = playSteps.findIndex(({ id }) => id === idStr);
  return index >= 0 ? playSteps[index + 1]?.id : undefined;
}
