export const EVENT_STEP = 'events';

export const phaseSteps = [
  {
    id:EVENT_STEP, number:1, title:'Solo Scenarios & Yearly Events', short:'Events & solos', pages:'1',
    sections:[
      { text:'If you missed the year’s adventures, roll 1d6 on Summer Solo and follow the result. Ask the GM when a result needs a ruling, and report what happened.' },
      { text:'Every knight rolls 1d20 on Yearly Events and reports the outcome to the GM. The playbook rolls this die when you reach the event.' },
      { text:'Landed means a vassal knight who holds land, such as a manor.' }
    ]
  },
  {
    id:'experience', number:2, title:'Experience Rolls', short:'Experience', pages:'1',
    sections:[
      { text:'Roll a d20 for each checked ability. Add 1 if the die exceeds the current score. If the score is already 20 or higher, add 1 on a natural 20.' },
      { text:'Record the new scores and clear the checks you used.' }
    ]
  },
  {
    id:'aging', number:3, title:'Aging', short:'Aging', pages:'1–2',
    sections:[
      { title:'Knight and squire', text:'At age 35 or older, roll 2d6 to find how many attribute rolls to make. Roll 1d6 for each. Subtract 1 for every attribute rolled, including repeated hits. Tell the GM if your squire is 21 or older.' },
      { tables:['agingCount','agingLoss'] },
      { title:'Household survival', text:'Roll 1d20 for each employee outside the family. Use the Women column only for married women aged 15–40 who are not player-knights’ wives. Ask the GM which column to use at a shared age boundary.' },
      { tables:['survival'] }
    ]
  },
  {
    id:'economy', number:4, title:'Economic Circumstances', short:'Economy', pages:'2',
    sections:[
      { text:'Total the year’s income and losses and update your Roll20 character sheet. Tell the GM if you want to build something or hire someone.' }
    ]
  },
  {
    number:5, title:'Blank in the handout', pages:'2',
    sections:[{ text:'The handout gives no procedure for step 5.' }]
  },
  {
    id:'family', number:6, title:'Family Rolls', short:'Family', pages:'2–3',
    sections:[
      { title:'Unwed', text:'Test Loyalty (Roderick) for permission to marry. Success lets you marry a commoner with a £1d6 dowry and 10 Glory. To seek a better match, test Courtesy and tell the GM if you succeed.' },
      { title:'Married', text:'Roll 1d20 for pregnancy. Subtract 1 for each year the mother is over 30, and subtract 10 if she gave birth last year. A total of 8 or more means a birth. Roll another 1d20, adding 1 for the first child. Tell the GM if the result is below 3, above 18, or at most the mother’s age minus 30.' },
      { title:'Household advancement', text:'Raise each key skill and Passion by 1 up to 15. For scores of 16–19, increase by 1 on a natural 6 on 1d6. For scores of 20 or more, increase by 1 on a natural 20 on 1d20.' },
      { title:'Family event', text:'Ask the GM what has happened among your family and connections.' }
    ]
  },
  {
    id:'training', number:7, title:'Training & Practice', short:'Training', pages:'3',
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
    id:'glory', number:8, title:'Calculate Glory', short:'Glory', pages:'3',
    sections:[
      { text:'Add Glory from play, solos, and the manor. Add the full scores of famous Traits and Passions rated 16 or higher, applicable religious or chivalric bonuses, and 1 Glory per £ spent on conspicuous consumption. Update your character sheet.' }
    ]
  },
  {
    id:'bonuses', number:9, title:'Apply Bonuses from Glory', short:'Glory bonuses', pages:'3',
    sections:[
      { text:'If your Glory passed a 1,000-point threshold this year, immediately add 1 to an Attribute, Trait, Passion, or Skill of your choice.' }
    ]
  }
];

export const phaseTables = {
  agingCount:{
    title:'Attributes affected',
    headings:['2d6','Attribute rolls'],
    rows:[['2 or 12','4'],['3 or 11','3'],['4 or 10','2'],['5 or 9','1'],['6–8','0']]
  },
  agingLoss:{
    title:'Attribute reduced',
    headings:['1d6','Result'],
    rows:[['1','SIZ'],['2','DEX'],['3','STR'],['4','CON'],['5','APP'],['6','No loss']]
  },
  survival:{
    title:'Household survival',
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

export const activePhaseSteps = phaseSteps.filter(({ id }) => id);

export function stepById(idStr) {
  return activePhaseSteps.find(({ id }) => id === idStr);
}

export function currentPhaseStep(yearObj) {
  return stepById(yearObj.phase?.active) || stepById(EVENT_STEP);
}

export function phaseEntry(yearObj, idStr) {
  return yearObj?.phase?.entries?.[idStr] || { note:'', complete:false };
}

export function phaseProgress(yearObj) {
  return activePhaseSteps.filter(({ id }) => phaseEntry(yearObj, id).complete).length;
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
  const index = activePhaseSteps.findIndex(({ id }) => id === idStr);
  return index >= 0 ? activePhaseSteps[index + 1]?.id : undefined;
}
