import './style.css';
import { attributes, type Attribute, type GameState, type Key, type HistoryEntry } from './core/types';
import { advance, choose, createGame, choiceAffordable, choiceVisible, random, visibleRisk } from './core/game';
import { eligibleTalents, hasTalent } from './core/talents';
import { eventById, origins, rules, talentById, validateContent } from './data';
import { readRun, writeRun } from './storage/local';

validateContent();
const root = document.querySelector<HTMLDivElement>('#app')!;
const saved = readRun();
let run = saved.state;
let screen: 'home' | 'origin' | 'allocation' | 'talents' | 'play' | 'summary' = 'home';
let notice = saved.error;
let focusTarget = '';
const names: Record<Key, string> = { CHR: '容', TAL: '才', GUI: '心', VIT: '体', FATE: '运', STA: '势', REP: '人缘', SIL: '银子', FAV: '圣宠', TAI: '太后好感' };
const meanings: Record<Attribute, string> = { CHR: '仪态与容貌', TAL: '诗书与手艺', GUI: '看懂弦外之音', VIT: '撑住长夜与责罚', FATE: '机缘与失手后的退路' };
const modules: Record<string, string> = { duty: '当差', punish: '责罚', eavesdrop: '听墙角', favor: '人情', money: '银子', encounter: '御前', power: '权力', exit: '去留' };
const outcomeNames = { great: '大成功', success: '成功', partial: '惨胜', failure: '失手', free: '落定' };
const seasons = ['春', '夏', '秋', '冬'];
let draft = freshDraft();

function freshDraft() {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const allocation = Object.fromEntries(attributes.map(key => [key, 0])) as Record<Attribute, number>;
  for (let i = 0; i < rules.allocationPoints; i++) allocation[attributes[i % attributes.length]] += 1;
  return { name: '清禾', originId: '0', allocation,
    selected: [] as number[], offered: [] as number[], seed, rng: seed };
}
function h(value: unknown): string { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!); }
function age(step: number) { return `${14 + Math.floor((step - 1) / 4)}岁 · ${seasons[(step - 1) % 4]}`; }
function button(label: string, action: string, className = 'button primary', disabled = false) {
  return `<button class="${className}" data-action="${action}"${disabled ? ' disabled' : ''}>${label}</button>`;
}
function remainingTalentPoints() { return 4 - draft.selected.reduce((sum, id) => sum + talentById.get(id)!.points, 0); }
function drawTalents() {
  const pool = eligibleTalents(draft.selected, remainingTalentPoints());
  draft.offered = [];
  while (pool.length && draft.offered.length < 3) {
    const index = Math.floor(random(draft) * pool.length);
    draft.offered.push(pool.splice(index, 1)[0].id);
  }
}
function setRun(next: GameState) {
  run = next;
  if (!writeRun(next)) notice = '这台浏览器暂时不能保存日记。本局仍可继续，刷新后可能无法续玩。';
}
function shell(content: string, layout = '') {
  root.innerHTML = `<div class="page ${layout}"><header class="site-header"><button class="wordmark" data-action="home" aria-label="宫墙之内，回到封面"><span class="wordmark-seal">宫</span><span>宫墙之内<small>PALACE LIFE</small></span></button><div class="header-right"><span class="edition">宫女人生 · 第一幕</span>${screen !== 'home' ? button('回到封面', 'home', 'text-button') : '<span class="edition-label">一段尚未写完的人生</span>'}</div></header>${notice ? `<div class="notice" role="status">${h(notice)}</div>` : ''}${content}<footer class="site-footer"><span>宫门深锁，纸上留名。</span><span>十四岁入宫 · 第一幕试玩</span></footer></div>`;
  if (focusTarget) { root.querySelector<HTMLElement>(focusTarget)?.focus(); focusTarget = ''; }
}
function home() {
  const resume = run ? button(run.phase === 'finished' ? '翻看上一段日记' : '续写这段人生', 'resume', 'button secondary') : '';
  shell(`<main class="cover"><section class="cover-copy"><div class="eyebrow"><span class="red-line"></span>第一幕 / 宫女</div><h1>宫墙<span>之内</span><i aria-hidden="true">入宫录</i></h1><p class="cover-quote">你入宫那年十四岁。<br>这座宫殿，会决定你能活多久。</p><p class="cover-description">从一碗凉饭、一趟夜差开始。<br>银子要攒，人情要还。说出口的话，不能收回。</p><div class="cover-actions">${button('写下我的名字 <span aria-hidden="true">→</span>', 'new')}${resume}</div><p class="cover-note">四种出身 · ${rules.steps}个季度 · 每一步，自己选</p>${run && run.phase !== 'finished' ? '<p class="cover-note">新人生踏进宫门后，会替换当前日记。</p>' : ''}</section><aside class="cover-art" aria-label="宫门与入宫名册插画"><div class="moon" aria-hidden="true"></div><div class="palace-gate" aria-hidden="true"><div class="roof"></div><div class="lintel">内廷</div><div class="gate-doors"><span></span><span></span></div><div class="gate-step"></div></div><div class="ledger-paper"><span class="ledger-label">内务府 · 入宫名册</span><div class="ledger-lines"><span>姓名　尚未记下</span><span>年岁　十四</span><span>前程　未定</span></div><span class="round-seal">待<br>入宫</span></div><span class="art-caption">红墙之下，皆是人间。</span></aside></main><section class="cover-rules"><article><b>一</b><div><h2>出身，是你的来处</h2><p>御前、洒扫、浣衣局、辛者库。<br>去处不同，看见的宫殿也不同。</p></div></article><article><b>二</b><div><h2>选择，会留下痕迹</h2><p>撑过一夜，欠下一份情。<br>旧事会回来找你。</p></div></article><article><b>三</b><div><h2>活着，也是一个答案</h2><p>失手不一定致命。<br>人缘尽失、再犯旧错，才真要命。</p></div></article></section>`, 'cover-page');
}
function setupHeader(step: number, title: string, subtitle: string) {
  return `<div class="setup-heading"><div class="setup-steps">${['出身', '资质', '性情'].map((name, index) => `<span class="${index === step ? 'active' : index < step ? 'done' : ''}"><i>${index + 1}</i>${name}</span>`).join('')}</div><h1 tabindex="-1" id="screen-title">${title}</h1><p>${subtitle}</p></div>`;
}
function originScreen() {
  shell(`<main class="setup">${setupHeader(0, '先记下来处', '宫门之外的身份，会决定你被分到哪一座院子。')}<label class="name-field">名册上的名字<input id="player-name" maxlength="16" value="${h(draft.name)}" autocomplete="off" placeholder="写一个名字" /></label><div class="origin-grid">${origins.map((origin, index) => `<button class="origin-card ${origin.id === draft.originId ? 'selected' : ''}" data-origin="${origin.id}" aria-pressed="${origin.id === draft.originId}"><span class="card-number">〇${index + 1}</span><span class="place">${h(origin.place)}</span><h2>${h(origin.name)}</h2><p>${h(origin.description)}</p><div class="origin-stats"><span>势 ${origin.status}</span><span>银子 ${origin.silver} 两</span><span>人缘 ${origin.reputation}</span></div><span class="card-check" aria-hidden="true">${origin.id === draft.originId ? '✓' : '○'}</span></button>`).join('')}</div><div class="setup-bottom"><p>出身不能改。入宫之后，路要自己走。</p>${button('记好来处，分配资质 →', 'allocation')}</div></main>`);
}
function allocationScreen() {
  const remaining = rules.allocationPoints - attributes.reduce((sum, key) => sum + draft.allocation[key], 0);
  const origin = origins.find(origin => origin.id === draft.originId)!;
  shell(`<main class="setup allocation-setup">${setupHeader(1, '你带什么进宫', `${rules.allocationPoints}点资质，只够顾全几样。没有哪条路能事事周全。`)}<div class="allocation-layout"><aside class="allocation-note"><span class="eyebrow">剩余资质</span><strong>${remaining}<small>/ ${rules.allocationPoints}</small></strong><p>每项 0–8 点<br>出身附带的资质另计</p><div class="origin-note"><b>${h(origin.name)}</b><span>${h(origin.place)}</span><span>${Object.entries(origin.bonus).map(([key, value]) => `${names[key as Attribute]} +${value}`).join(' · ')} / 势 ${origin.status}</span></div></aside><div class="attribute-editor">${attributes.map(key => `<div class="allocation-row"><div class="attribute-title"><b>${names[key]}</b><span>${meanings[key]}</span></div><div class="allocation-bar" aria-hidden="true">${Array.from({ length: 8 }, (_, index) => `<i class="${index < draft.allocation[key] ? 'filled' : ''}"></i>`).join('')}</div><div class="stepper"><button data-attribute="${key}" data-change="-1" aria-label="减少${names[key]}" ${draft.allocation[key] <= 0 ? 'disabled' : ''}>−</button><output aria-label="${names[key]}当前点数">${draft.allocation[key]}</output><button data-attribute="${key}" data-change="1" aria-label="增加${names[key]}" ${remaining <= 0 || draft.allocation[key] >= 8 ? 'disabled' : ''}>＋</button></div></div>`).join('')}</div></div><div class="setup-bottom">${button('← 重看来处', 'origin', 'text-button')}${button('选定资质，看看性情 →', 'talents', 'button primary', remaining !== 0)}</div></main>`);
}
function talentScreen() {
  const remaining = remainingTalentPoints();
  const done = remaining === 0 || draft.offered.length === 0;
  const clean = (text: string) => h(text.replace(/`/g, '').replace(/（\*\*隐藏\*\*）/g, ''));
  shell(`<main class="setup">${setupHeader(2, done ? '性情已定' : '你的性情，会替你说话', done ? '这些长处与软肋，会跟你一起走进宫门。' : '每轮三张，择其一。共四点，选过的性情不能更换。')}<div class="talent-budget"><span>尚余 <b>${remaining}</b> 点性情</span><span>白 1 · 蓝 2 · 紫 3 · 橙 4</span></div>${done ? `<div class="ready-statement"><span class="ready-seal">已记</span><h2>${h(draft.name || '清禾')}，十四岁</h2><p>名册合上了。门里的人在叫你。</p></div>` : `<div class="talent-grid">${draft.offered.map(id => { const talent = talentById.get(id)!; return `<button class="talent-card grade-${talent.points}" data-talent="${id}"><span class="talent-grade">${['', '凡品', '良品', '上品', '绝品'][talent.points]} · ${talent.points}点</span><h2>${h(talent.name)}</h2><p class="talent-effect">${clean(talent.effect)}</p><p class="talent-price"><span>代价</span>${talent.price === '—' ? '无' : clean(talent.price)}</p><span class="talent-hint">${clean(talent.hint)}</span><span class="talent-select">记下这份性情 →</span></button>`; }).join('')}</div>`}<div class="chosen-talents"><span>已记下</span>${draft.selected.length ? draft.selected.map(id => `<b class="selected-talent">${h(talentById.get(id)!.name)}</b>`).join('') : '<i>尚未落笔</i>'}</div><div class="setup-bottom"><p>有些长处，是带着代价来的。</p>${done ? button('踏进宫门 →', 'start') : '<span class="muted">选一张，继续写下去</span>'}</div></main>`);
}
function statPanel(state: GameState) {
  const origin = origins.find(origin => origin.id === state.originId)!;
  const relation = state.flags.includes('ally_cuier') ? '翠儿 · 相互照应' : state.flags.includes('cuier_失望') ? '翠儿 · 有了隔阂' : state.flags.includes('owe_cuier') ? '翠儿 · 欠一份情' : '翠儿 · 同屋而居';
  return `<aside class="profile-panel"><div class="profile-name"><span class="tiny-seal">名册</span><h2>${h(state.name)}</h2><p>${h(origin.name)} · ${h(origin.place)}</p></div><div class="resource-grid"><div><span>银子</span><b data-stat="SIL">${state.values.SIL}<small>两</small></b></div><div><span>人缘</span><b data-stat="REP" class="${state.values.REP < 0 ? 'negative' : ''}">${state.values.REP}</b></div></div><div class="profile-attributes">${[...attributes, 'STA' as const].map(key => `<div><span>${names[key]}</span><div class="mini-bar" aria-hidden="true"><i style="width:${Math.min(100, state.values[key] * 10)}%"></i></div><b data-stat="${key}">${state.values[key]}</b></div>`).join('')}</div><div class="profile-section"><span>性情</span><p>${state.talents.map(id => `<b class="small-tag">${h(talentById.get(id)!.name)}</b>`).join('')}</p></div><div class="profile-section"><span>宫里的人</span><p class="relationship">${relation}</p>${state.flags.includes('owe_gugu') ? '<p class="relationship">姑姑 · 留过情面</p>' : ''}${state.flags.includes('enemy_li_gonggong') ? '<p class="relationship negative">李公公 · 记了你的账</p>' : ''}</div>${state.rumors.length || hasTalent(state, '野心') ? `<div class="profile-section"><span>墙后旧闻</span><p>${state.rumors.length} / 3 条${state.rumors.length === 3 || hasTalent(state, '野心') ? ' · 另一条路已浮现' : ''}</p></div>` : ''}${state.pending ? `<div class="pending-note"><b>一笔旧账尚未结清</b><span>将在${age(Math.min(state.pending.due, state.maxSteps))}追来</span></div>` : ''}<details class="profile-extra"><summary>翻看更多</summary><p>圣宠 ${state.values.FAV} · 太后好感 ${state.values.TAI}</p><p>${state.lifeSaved ? '命硬，已经救过你一次。' : '话说出口，不能收回。'}</p></details></aside>`;
}
function changes(entry: HistoryEntry) {
  return Object.entries(entry.delta).map(([key, value]) => `<span class="change ${value < 0 ? 'loss' : 'gain'}">${names[key as Key]} ${value > 0 ? '+' : ''}${value}${key === 'SIL' ? '两' : ''}</span>`).join('');
}
function playScreen() {
  if (!run) { screen = 'home'; render(); return; }
  if (run.phase === 'finished') { screen = 'summary'; summaryScreen(); return; }
  const state = run;
  const event = eventById.get(state.currentEventId!)!;
  const last = state.history.at(-1);
  const progress = `<div class="season-track" aria-label="第${state.step}季，共${state.maxSteps}季">${Array.from({ length: state.maxSteps }, (_, index) => `<i class="${index + 1 < state.step ? 'past' : index + 1 === state.step ? 'current' : ''}" title="第${index + 1}季"></i>`).join('')}</div>`;
  const choices = event.choices.map((choice, index) => {
    if (!choiceVisible(choice, state)) return '';
    const affordable = choiceAffordable(choice, state);
    const cost = Object.entries(choice.cost).map(([key, value]) => `${names[key as Key]} ${value}${key === 'SIL' ? '两' : '点'}`).join(' · ');
    const risk = visibleRisk(event, choice, state);
    return `<button class="choice ${choice.hidden ? 'hidden-choice' : ''}" data-choice="${index}"${affordable ? '' : ' disabled'}><span class="choice-number">${String(index + 1).padStart(2, '0')}</span><span class="choice-copy"><b>${h(choice.text)}</b>${cost ? `<small>${h(cost)}${affordable ? '' : ' · 尚不足'}</small>` : ''}</span>${risk ? `<span class="risk">${h(risk)}</span>` : ''}<span class="choice-arrow" aria-hidden="true">→</span></button>`;
  }).join('');
  const result = last ? `<div class="event-result ${state.death ? 'fatal-result' : ''}" role="status"><span class="result-label ${last.kind}">${state.death ? h(state.death) : outcomeNames[last.kind]}</span><p>${h(last.text)}</p><div class="changes">${changes(last)}</div></div>` : '';
  const nextLabel = state.death ? '合上这段人生 →' : state.step >= state.maxSteps || (state.flags.includes('官女子') && !state.flags.includes('选择留下')) ? '回看这些宫女日子 →' : '下一季 →';
  shell(`<main class="play-layout">${statPanel(state)}<section class="diary-panel"><div class="diary-heading"><div><span class="eyebrow">第一幕 · 宫女</span><h1 id="screen-title" tabindex="-1">${age(state.step)}</h1></div><span class="season-count">第 <b>${state.step}</b> / ${state.maxSteps} 季</span></div>${progress}<article class="event-card"><div class="event-meta"><span>${modules[event.module]}</span><span>宫中日记 · 第${state.step}页</span></div><h2>${h(event.title.replace(/（.*?）/g, ''))}</h2><p class="event-text">${h(event.text)}</p>${state.phase === 'choice' ? `<div class="choice-prompt"><span></span>你会怎么做<span></span></div><div class="choices">${choices}</div><p class="choice-note">${state.values.GUI < 4 ? '话里的意思，你还看不太明白。' : '你看出了些端倪。但这一步，还得自己走。'}</p>` : result + `<div class="next-action">${button(nextLabel, 'advance')}</div>`}</article>${state.history.length > 0 ? `<details class="past-pages"><summary>翻看旧页 <span>${state.history.length}件旧事</span></summary>${timeline(state.history.slice(0, state.phase === 'result' ? -1 : undefined))}</details>` : ''}</section></main>`, 'play-page');
}
function timeline(entries: HistoryEntry[]) {
  return `<ol class="timeline">${entries.map(entry => `<li><time>${age(entry.step)}</time><div><h3>${h(entry.title)}<span>${outcomeNames[entry.kind]}</span></h3><p class="timeline-choice">${h(entry.choice)}</p><p>${h(entry.text)}</p><div class="changes">${changes(entry)}</div></div></li>`).join('')}</ol>`;
}
function summaryScreen() {
  if (!run) return home();
  const state = run;
  const promoted = state.flags.includes('官女子') && !state.flags.includes('选择留下');
  const title = state.death ? '这段人生，止在这里' : promoted ? '你换了身衣裳' : '宫女的日子，暂且落笔';
  const description = state.death ? `你没能走出这座宫殿。名册上的${h(state.name)}，后来被划去了。`
    : promoted ? '你从下房搬了出去。迈过这道门，后面的路还很长。'
      : '你活着走过了这些季度。有些事记在纸上，有些人留在心里。后宫的岁月，还没有写到。';
  shell(`<main class="summary-page"><div class="summary-heading"><span class="ending-stamp ${state.death ? 'death-stamp' : ''}">${state.death ? '终' : '第一幕'}</span><span class="eyebrow">${state.death ? h(state.death) : '入宫日记 · 第一幕完'}</span><h1 id="screen-title" tabindex="-1">${title}</h1><p>${description}</p></div><div class="summary-stats"><div><span>名册上的名字</span><b>${h(state.name)}</b></div><div><span>走过的季度</span><b>${state.step}<small>季</small></b></div><div><span>留下的银子</span><b>${state.values.SIL}<small>两</small></b></div><div><span>宫中的人缘</span><b>${state.values.REP}</b></div></div><div class="summary-recap"><span class="eyebrow">一页一页，成了一段人生</span>${timeline(state.history)}</div><div class="summary-actions">${button('再写一段人生 →', 'new')}${button('回到封面', 'home', 'button secondary')}</div><p class="summary-note">本次试玩止于第一幕。第二幕的故事，尚待展开。</p></main>`, 'summary-layout');
}
function render() {
  if (screen === 'home') home();
  else if (screen === 'origin') originScreen();
  else if (screen === 'allocation') allocationScreen();
  else if (screen === 'talents') talentScreen();
  else if (screen === 'play') playScreen();
  else summaryScreen();
}
root.addEventListener('input', event => {
  const target = event.target as HTMLInputElement;
  if (target.id === 'player-name') draft.name = target.value;
});
root.addEventListener('click', event => {
  const target = (event.target as Element).closest<HTMLButtonElement>('button');
  if (!target || target.disabled) return;
  try {
    if (target.dataset.origin !== undefined) { draft.originId = target.dataset.origin; render(); return; }
    if (target.dataset.attribute) {
      const key = target.dataset.attribute as Attribute;
      const change = Number(target.dataset.change);
      const remaining = rules.allocationPoints - attributes.reduce((sum, key) => sum + draft.allocation[key], 0);
      if ((change > 0 && remaining > 0 && draft.allocation[key] < rules.allocationCap) || (change < 0 && draft.allocation[key] > 0)) draft.allocation[key] += change;
      focusTarget = `[data-attribute="${key}"][data-change="${change}"]`;
      render(); return;
    }
    if (target.dataset.talent) {
      const id = Number(target.dataset.talent);
      if (!draft.offered.includes(id)) return;
      draft.selected.push(id); drawTalents(); focusTarget = '#screen-title'; render(); return;
    }
    if (target.dataset.choice !== undefined && run?.phase === 'choice') {
      setRun(choose(run, Number(target.dataset.choice))); focusTarget = '#screen-title'; render(); return;
    }
    const action = target.dataset.action;
    if (action === 'new') { draft = freshDraft(); screen = 'origin'; }
    else if (action === 'home') screen = 'home';
    else if (action === 'origin') screen = 'origin';
    else if (action === 'allocation') screen = 'allocation';
    else if (action === 'talents') { draft.selected = []; drawTalents(); screen = 'talents'; }
    else if (action === 'start') { setRun(createGame(draft.name, draft.originId, draft.allocation, draft.selected, draft.seed)); screen = 'play'; }
    else if (action === 'resume') screen = run?.phase === 'finished' ? 'summary' : 'play';
    else if (action === 'advance' && run?.phase === 'result') { const next = advance(run); setRun(next); screen = next.phase === 'finished' ? 'summary' : 'play'; }
    focusTarget = '#screen-title'; render(); window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (error) { notice = error instanceof Error ? error.message : '这一步没有落定，请再试一次。'; render(); }
});
render();
