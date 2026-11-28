import './style.css';
import { attributes, type Attribute, type GameState, type Key, type HistoryEntry } from './core/types';
import { advance, choose, createGame, choiceAffordable, choiceVisible, random, visibleRisk, eventText } from './core/game';
import { eligibleTalents, hasTalent } from './core/talents';
import { eventById, origins, rules, talentById, validateContent, npcs } from './data';
import { readRun, writeRun } from './storage/local';
import { lateTitle, heirAge } from './core/late-life';

validateContent();
const root = document.querySelector<HTMLDivElement>('#app')!;
const saved = readRun();
let run = saved.state;
let screen: 'home' | 'origin' | 'allocation' | 'talents' | 'play' | 'summary' = 'home';
let notice = saved.error;
let focusTarget = '';
const names: Record<Key, string> = { CHR: '容', TAL: '才', GUI: '心', VIT: '体', FATE: '运', STA: '势', REP: '人缘', SIL: '银子', FAV: '圣宠', TAI: '太后好感' };
const meanings: Record<Attribute, string> = { CHR: '仪态与容貌', TAL: '诗书与手艺', GUI: '看懂弦外之音', VIT: '撑住长夜与责罚', FATE: '机缘与失手后的退路' };
const modules: Record<string, string> = { duty: '当差', punish: '责罚', eavesdrop: '听墙角', favor: '人情', money: '银子', encounter: '御前', power: '权力', exit: '去留', care: '照护' };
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
function age(value: number, act = 1) { return act === 1 ? `${Math.floor(value)}岁 · ${seasons[Math.round((value % 1) * 4)]}` : `${value}—${value + (act === 2 ? 1 : 2)}岁`; }
const actNames = ['', '第一幕 · 宫女', '第二幕 · 后宫', '第三幕 · 晚年'];
const paused = (state: GameState) => state.phase === 'finished' || state.phase === 'interlude';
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
  root.innerHTML = `<div class="page ${layout}"><header class="site-header"><button class="wordmark" data-action="home" aria-label="宫墙之内，回到封面"><span class="wordmark-seal">宫</span><span>宫墙之内<small>PALACE LIFE</small></span></button><div class="header-right"><span class="edition">宫女人生 · 三幕</span>${screen !== 'home' ? button('回到封面', 'home', 'text-button') : '<span class="edition-label">每一种结尾，都是人生</span>'}</div></header>${notice ? `<div class="notice" role="status">${h(notice)}</div>` : ''}${content}<footer class="site-footer"><span>宫门深锁，纸上留名。</span><span>十四岁入宫 · 三幕人生</span></footer></div>`;
  if (focusTarget) { root.querySelector<HTMLElement>(focusTarget)?.focus(); focusTarget = ''; }
}
function home() {
  const resume = run ? button(paused(run) ? '翻看这段日记' : '续写这段人生', 'resume', 'button secondary') : '';
  shell(`<main class="cover"><section class="cover-copy"><div class="eyebrow"><span class="red-line"></span>第一幕 / 宫女</div><h1>宫墙<span>之内</span><i aria-hidden="true">入宫录</i></h1><p class="cover-quote">你入宫那年十四岁。<br>这座宫殿，会决定你能活多久。</p><p class="cover-description">从一碗凉饭、一趟夜差开始。<br>银子要攒，人情要还。说出口的话，不能收回。</p><div class="cover-actions">${button('写下我的名字 <span aria-hidden="true">→</span>', 'new')}${resume}</div><p class="cover-note">四种出身 · ${rules.steps}个季度入宫 · 后宫岁月 · 晚年归属</p>${run && !paused(run) ? '<p class="cover-note">新人生踏进宫门后，会替换当前日记。</p>' : ''}</section><aside class="cover-art" aria-label="宫门与入宫名册插画"><div class="moon" aria-hidden="true"></div><div class="palace-gate" aria-hidden="true"><div class="roof"></div><div class="lintel">内廷</div><div class="gate-doors"><span></span><span></span></div><div class="gate-step"></div></div><div class="ledger-paper"><span class="ledger-label">内务府 · 入宫名册</span><div class="ledger-lines"><span>姓名　尚未记下</span><span>年岁　十四</span><span>前程　未定</span></div><span class="round-seal">待<br>入宫</span></div><span class="art-caption">红墙之下，皆是人间。</span></aside></main><section class="cover-rules"><article><b>一</b><div><h2>出身，是你的来处</h2><p>御前、洒扫、浣衣局、辛者库。<br>去处不同，看见的宫殿也不同。</p></div></article><article><b>二</b><div><h2>选择，会留下痕迹</h2><p>撑过一夜，欠下一份情。<br>旧事会回来找你。</p></div></article><article><b>三</b><div><h2>活着，也是一个答案</h2><p>有些失手还能挽回。<br>有些选择，会让人生提前落笔。</p></div></article></section>`, 'cover-page');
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
  const relation = state.flags.includes('ally_cuier') ? '翠儿 · 相互照应' : state.flags.includes('cuier_失望') ? '翠儿 · 有了隔阂' : state.flags.includes('owe_cuier') ? '翠儿 · 曾替她担过事' : '翠儿 · 同屋而居';
  const unit = state.act === 1 ? 0.25 : state.act === 2 ? 1 : 2;
  const due = state.pending ? state.age + (state.pending.dueTurn - state.turn) * unit : 0;
  const people = state.act === 1 ? `<p class="relationship">${relation}</p>` : npcs.map(npc => `<p class="relationship ${state.npcs[npc.id as keyof typeof state.npcs].relation < 0 ? 'negative' : ''}">${h(state.act === 3 && npc.id === 'queen' ? state.rank === '皇后' ? '前任皇后' : '先帝皇后' : npc.name)} · ${!state.npcs[npc.id as keyof typeof state.npcs].alive ? '已故' : ['结怨', '疏远', '往来', '照应', '亲近'][state.npcs[npc.id as keyof typeof state.npcs].relation + 2]}</p>`).join('');
  const children = state.children.map((child, index) => `<p>${h(child.name)} · ${Math.max(0, Math.floor(Math.max(state.age, state.succession?.changedAge ?? 0) - child.bornAge))}岁 · ${child.adoptedByPlayer ? '正式收养 · ' : ''}${child.kinship === 'birth' ? '亲生' : '受托'}${child.royal ? '皇嗣' : '晚辈'} · ${child.alive ? `照料关系记录：${child.guardian === 'player' ? '你' : child.guardian === 'outside' ? '外头亲友' : !state.npcs[child.guardian].alive ? '原监护已故，待接手' : h(npcs.find(npc => npc.id === child.guardian)!.name)}照料` : '已故'}</p>`).join('');
  return `<aside class="profile-panel"><div class="profile-name"><span class="tiny-seal">名册</span><h2>${h(state.name)}</h2><p>${h(lateTitle(state))} · ${h(origin.name)}</p></div><div class="resource-grid"><div><span>银子</span><b data-stat="SIL">${state.values.SIL}<small>两</small></b></div><div><span>人缘</span><b data-stat="REP" class="${state.values.REP < 0 ? 'negative' : ''}">${state.values.REP}</b></div>${state.act > 1 ? `<div><span>${state.act === 3 ? '旧宠记录' : '圣宠'}</span><b>${state.values.FAV}</b></div><div><span>${state.act === 3 ? '旧朝认可' : '太后好感'}</span><b>${state.values.TAI}</b></div>` : ''}</div><div class="profile-attributes">${[...attributes, 'STA' as const].map(key => `<div><span>${names[key]}</span><div class="mini-bar" aria-hidden="true"><i style="width:${Math.min(100, state.values[key] * 10)}%"></i></div><b>${state.values[key]}</b></div>`).join('')}</div><div class="profile-section"><span>性情</span><p>${state.talents.map(id => `<b class="small-tag">${h(talentById.get(id)!.name)}</b>`).join('')}</p></div><div class="profile-section"><span>宫里的人</span>${people}</div>${children || state.pregnancy ? `<div class="profile-section"><span>牵挂</span>${state.pregnancy ? `<p>妊娠已确认 · ${state.pregnancy.risk === 'high' ? '有明确风险' : '照护中'}</p>` : ''}${children}</div>` : ''}${state.succession ? `<div class="profile-section"><span>新朝</span><p>${h(state.succession.heir.name)} · ${heirAge(state)}岁 · ${state.succession.heir.alive ? state.lateLife?.title === 'empress_regnant' ? '已退位' : '在位' : '已故'}</p><p>${state.lateLife?.title === 'empress_regnant' ? '已接受改元与废立' : state.lateLife?.regency === 'active' ? '有期限的辅政' : state.lateLife?.regency === 'overreach' ? '成年后继续独揽' : '按实际名分奉养'}</p>${state.lateLife?.restriction !== 'none' ? '<p>行动受到限制</p>' : ''}</div>` : ''}${state.route === 'service' ? '<div class="profile-section"><span>留下的路</span><p>当差与掌事 · 不再进入妃嫔线</p></div>' : ''}${state.rumors.length || hasTalent(state, '野心') ? `<div class="profile-section"><span>墙后旧闻</span><p>${state.rumors.length} / 3 条 · 后续路线线索</p></div>` : ''}${state.pending ? `<div class="pending-note"><b>一笔旧账尚未结清</b><span>${due >= (state.act === 1 ? 14 + state.maxSteps / 4 : state.act === 2 ? 45 : 69) ? '幕末清算' : `将在${age(due, state.act)}追来`}</span></div>` : ''}<details class="profile-extra"><summary>翻看更多</summary>${state.act === 1 ? `<p>圣宠 ${state.values.FAV} · 太后好感 ${state.values.TAI}</p>` : ''}<p>${state.lifeSaved ? '命硬，已经救过你一次。' : '话说出口，不能收回。'}</p></details></aside>`;
}
function changes(entry: HistoryEntry) {
  return Object.entries(entry.delta).map(([key, value]) => `<span class="change ${value < 0 ? 'loss' : 'gain'}">${names[key as Key]} ${value > 0 ? '+' : ''}${value}${key === 'SIL' ? '两' : ''}</span>`).join('');
}
function playScreen() {
  if (!run) { screen = 'home'; render(); return; }
  if (paused(run)) { screen = 'summary'; summaryScreen(); return; }
  const state = run;
  const event = eventById.get(state.currentEventId!)!;
  const last = state.history.at(-1);
  const unit = state.act === 1 ? '季' : state.act === 2 ? '年' : '段';
  const progress = `<div class="season-track" aria-label="第${state.step}${unit}，共${state.maxSteps}${unit}">${Array.from({ length: state.maxSteps }, (_, index) => `<i class="${index + 1 < state.step ? 'past' : index + 1 === state.step ? 'current' : ''}" title="第${index + 1}${unit}"></i>`).join('')}</div>`;
  const choices = event.choices.map((choice, index) => {
    if (!choiceVisible(choice, state)) return '';
    const affordable = choiceAffordable(choice, state);
    const cost = Object.entries(choice.cost).map(([key, value]) => `${names[key as Key]} ${value}${key === 'SIL' ? '两' : '点'}`).join(' · ');
    const risk = visibleRisk(event, choice, state);
    return `<button class="choice ${choice.hidden ? 'hidden-choice' : ''}" data-choice="${index}"${affordable ? '' : ' disabled'}><span class="choice-number">${String(index + 1).padStart(2, '0')}</span><span class="choice-copy"><b>${h(choice.text)}</b>${cost ? `<small>${h(cost)}${affordable ? '' : ' · 尚不足'}</small>` : ''}</span>${risk ? `<span class="risk">${h(risk)}</span>` : ''}<span class="choice-arrow" aria-hidden="true">→</span></button>`;
  }).join('');
  const result = last ? `<div class="event-result ${state.death ? 'fatal-result' : ''}" role="status"><span class="result-label ${last.kind}">${state.death ? h(state.death) : outcomeNames[last.kind]}</span><p>${h(last.text)}</p><div class="changes">${changes(last)}</div></div>` : '';
  const nextLabel = state.death || state.route === 'left' || state.ending || state.act === 3 && state.step >= state.maxSteps ? '合上这段人生 →' : state.eventQueue.some(item => eventById.get(item.eventId)?.timing === 'followup') ? state.act === 3 ? '接着记这两年的事 →' : '接着记这一年的事 →' : state.act === 1 && state.step >= state.maxSteps ? '交接差事，进入后宫岁月 →' : state.age >= 44 && state.act === 2 ? '进入晚年 →' : `下一${unit} →`;
  shell(`<main class="play-layout">${statPanel(state)}<section class="diary-panel"><div class="diary-heading"><div><span class="eyebrow">${actNames[state.act]}</span><h1 id="screen-title" tabindex="-1">${age(state.age, state.act)}</h1></div><span class="season-count">第 <b>${state.step}</b> / ${state.maxSteps} ${unit}${event.timing === 'followup' ? state.act === 3 ? ' · 同段续页' : ' · 同年续页' : state.act === 3 ? ' · 每段两年' : ''}</span></div>${progress}<article class="event-card"><div class="event-meta"><span>${modules[event.module]}</span><span>宫中日记 · 第${state.step}页</span></div><h2>${h(event.title.replace(/（.*?）/g, ''))}</h2><p class="event-text">${h(eventText(event, state))}</p>${state.phase === 'choice' ? `<div class="choice-prompt"><span></span>你会怎么做<span></span></div><div class="choices">${choices}</div><p class="choice-note">${state.values.GUI + (hasTalent(state, '会看眼色') ? 2 : 0) < 4 ? '话里的意思，你还看不太明白。' : '你看出了些端倪。但这一步，还得自己走。'}</p>` : result + `<div class="next-action">${button(nextLabel, 'advance')}</div>`}</article>${state.history.length > 0 ? `<details class="past-pages"><summary>翻看旧页 <span>${state.history.length}件旧事</span></summary>${timeline(state.history.slice(0, state.phase === 'result' ? -1 : undefined))}</details>` : ''}</section></main>`, 'play-page');
}
function timeline(entries: HistoryEntry[]) {
  return `<ol class="timeline">${entries.map(entry => `<li><time>${entry.source === 'settlement' ? `${entry.age}岁 · 结算` : age(entry.age ?? 14 + (entry.step - 1) / 4, entry.act ?? 1)}</time><div><h3>${h(entry.title)}<span>${outcomeNames[entry.kind]}</span></h3><p class="timeline-choice">${h(entry.choice)}</p><p>${h(entry.text)}</p><div class="changes">${changes(entry)}</div></div></li>`).join('')}</ol>`;
}
function summaryScreen() {
  if (!run) return home();
  const state = run;
  const ending = state.ending!;
  const legend = ending.kind === 'empress_regnant';
  const description = state.death ? `这段人生止于${state.act === 1 ? `入宫第${state.step}季` : `${state.age}岁`}，死因为${h(state.death)}。名册上的名字被划去了，做过的选择仍留在这几页里。`
    : ending.kind === 'leave_palace' ? '手续与旧处分已结清，宫门外的路归自己走。'
    : legend ? `此事不见于正史。${h(state.succession?.heir.name ?? '先前的新君')}退居，改元的诏书换上你的名字。从宫女到女帝，你留下的是一个再也回不去的朝代。`
    : ending.kind === 'monastic' ? '你交出最后一串钥匙。宫中的纷争渐远，晨钟暮鼓从此成为日常。'
    : ending.kind === 'usurpation_failed' || ending.kind === 'confined' ? '门被守住，能传出去的只剩口信与旧纸。你还活着，宫门却从此离得更远。'
    : `日记记到${state.age}岁。这一页留下你的安排，旧事留在纸上，宫里的人仍各自往前走。`;
  shell(`<main class="summary-page ${legend ? 'legend-ending' : ''}"><div class="summary-heading"><span class="ending-stamp ${state.death ? 'death-stamp' : ''}">${legend ? '野史' : '终'}</span><span class="eyebrow">${h(ending.title)}</span><h1 id="screen-title" tabindex="-1">${state.death ? '这段人生，止在这里' : h(ending.title)}</h1><p>${description}</p></div><div class="summary-stats"><div><span>名册上的名字</span><b>${h(state.name)}</b></div><div><span>${state.death ? '人生止于' : '日记记到'}</span><b>${state.age}<small>岁</small></b></div><div><span>最后的名分</span><b>${h(lateTitle(state))}</b></div><div><span>留下的银子</span><b>${state.values.SIL}<small>两</small></b></div></div><div class="summary-recap"><span class="eyebrow">一页一页，成了一段人生</span>${timeline(state.history)}</div><div class="summary-actions">${button('再写一段人生 →', 'new')}${button('回到封面', 'home', 'button secondary')}</div><p class="summary-note">这段人生已经结束。可以翻看旧页，或重新入宫。</p></main>`, 'summary-layout');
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
    else if (action === 'resume') screen = run && paused(run) ? 'summary' : 'play';
    else if (action === 'advance' && run?.phase === 'result') { const next = advance(run); setRun(next); screen = paused(next) ? 'summary' : 'play'; }
    focusTarget = '#screen-title'; render(); window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (error) { notice = error instanceof Error ? error.message : '这一步没有落定，请再试一次。'; render(); }
});
render();
