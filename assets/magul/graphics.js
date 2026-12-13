"use strict";

const artRoot = "assets/magul/";
const gemIds = ["tamrang","geomun","nokjon","mungok","yeomjeong","mugok","pagun"];
const faceIds = ["fortune","strike","flurry","pierce","guard","evade","recover","cleanse","spirit","calm","still","falter","jinx","omen"];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const gemColors = ["#91a978","#8ba0bc","#c8ac61","#739dc3","#c77d72","#c4c7cb","#a78aba"];
const swordSocketRows = [203, 263, 323, 383, 447, 505, 568];
const inkWashArt = new Set(["items/sword", "monsters/rat_scholar", "monsters/apostate"]);

function artwork(file, className = "", eager = false) {
  return file ? `<img class="${className}" src="${artRoot}${file}.webp${inkWashArt.has(file) ? "?v=korean_ink" : ""}" alt="" decoding="async"${eager ? "" : ' loading="lazy"'}>` : "";
}

function gemImage(name, className = "item-art") {
  const index = gemPool.findIndex(g => g.name === name);
  return index < 0 ? "" : artwork("gems/" + gemIds[index], className);
}

const pendingGemFlash = new Set();
function swordPanel() {
  const flash = [...pendingGemFlash];
  pendingGemFlash.clear();
  return `<details class="sword-panel"${flash.length ? " open" : ""}><summary>${statIcon("칠성석")}사인검 · 칠성석</summary>
    <div class="sword-stage"><div class="sword-layout">${artwork("items/sword","sword-art")}${gemPool.map((g,i) => {
      const level = S.gems.filter(n => n === g.name).length;
      return `<button type="button" class="socket${level ? " active" : ""}${flash.includes(g.name) ? " gem-flash" : ""}" data-gem="${i}" style="--socket-color:${gemColors[i]};--slot-y:${swordSocketRows[i] / 1024 * 100}%" aria-label="${g.name} +${level}">${gemImage(g.name)}</button>`;
    }).join("")}</div></div><output class="asset-detail" aria-live="polite">보석을 선택하면 강화 단계와 효과가 표시됩니다.</output></details>`;
}

const faceEffects = [
  "필중 공격", "강한 일격", "추가 공격", "적 방어력 무시",
  "보호막 획득", "다음 공격 회피 및 반격", "공격·방어 피해 비례 회복", "상태이상 제거",
  "사용한 부적 회복", "기본 공격", "기본 공격", "공격 피해 감소",
  "다음 피격 피해 증가", "공격 실패 가능"
];

const previewCamera = [.46,.35,1];
let diceSerial = 0;

// The same 3D geometry defines the projected mesh and its unfolded faces.
const dieGeometry = faceNormals.map((normal,i) => {
  const n = norm(normal);
  const vertices = diceVertices.filter(v => dot(v,normal) === (i < 6 ? 2 : 3));
  const center = vertices[0].map((_,axis) => vertices.reduce((s,v) => s + v[axis],0) / vertices.length);
  const u = norm(cross(Math.abs(n[1]) > .98 ? [0,0,-1] : [0,1,0],n));
  const v = cross(n,u).map(x => -x);
  const path = vertices.map(p => [dot(p,u),dot(p,v)])
    .sort((a,b) => Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0]))
    .map(p => p.join(",")).join(" ");
  return {n,center,u,v,path};
});

function dieFace(svg,layout,i,matrix,light,selected) {
  const prefix = svg.dataset.mesh || (svg.dataset.mesh = "die" + (++diceSerial));
  const {path} = dieGeometry[i];
  const name = layout[i];
  const active = selected === i;
  const edge = active ? "#e8c883" : selected >= 0 && neighbors[selected].includes(i) ? "#ae9972" : "#76654a";
  const texture = artRoot + "faces/" + faceIds[faceNames.indexOf(name)] + ".webp";
  return `<g data-slot="${i}" transform="matrix(${matrix.join(" ")})">
    <clipPath id="${prefix}-${i}"><polygon points="${path}"/></clipPath>
    <g clip-path="url(#${prefix}-${i})">
      <polygon points="${path}" fill="#272019"/>
      <image href="${texture}" x="-1.6" y="-1.6" width="3.2" height="3.2" preserveAspectRatio="none"/>
      <polygon points="${path}" fill="#090705" opacity="${.58*(1-light)}"/>
      <text y=".18" class="face-name">${esc(name)}</text>
    </g><polygon points="${path}" fill="none" stroke="${edge}" stroke-width=".035"/>
  </g>`;
}

function renderDie(svg, layout, camera, selected = -1) {
  const forward = norm(camera);
  const right = norm(cross(Math.abs(forward[1]) > .98 ? [0,0,-1] : [0,1,0], forward));
  const up = cross(forward, right);
  svg.innerHTML = dieGeometry.map(({n,center,u,v},i) => {
    const light = dot(n,forward);
    if (light < .001) return "";
    const origin = [120 + 43 * dot(center,right), 103 - 43 * dot(center,up)];
    const matrix = [43*dot(u,right),-43*dot(u,up),43*dot(v,right),-43*dot(v,up),...origin];
    return dieFace(svg,layout,i,matrix,light,selected);
  }).join("");
}

// An edge-unfolding of the truncated octahedron centered on slot 5.
// Each row is the 2D rigid transform [cos, sin, translation x, translation y].
const dieNet = [
  [.866,.5,3.232,.866], [.5,-.866,-2.866,2.5], [.5,.866,2.5,-2.866],
  [-.866,.5,.866,3.232], [1,0,0,0], [0,1,4.464,4.464],
  [.966,.259,2,-1], [.707,-.707,4.366,-1.634], [.966,.259,1.366,1.366],
  [.259,.966,3.098,3.098], [.966,.259,-1.366,-1.366],
  [.259,.966,-3.098,-3.098], [.707,-.707,-1,2], [.259,-.966,-2.366,4.366]
];
function renderDieNet(svg,layout,selected) {
  svg.innerHTML = dieNet.map(([c,s,x,y],i) =>
    dieFace(svg,layout,i,[c,s,-s,c,x,y],1,selected)
  ).join("");
}


function drawBattleDie(face = S.lastFace, camera) {
  const svg = document.getElementById("battleMesh");
  if (!svg) return;
  const slot = S.layout.indexOf(face);
  renderDie(svg,S.layout,camera || (slot < 0 ? previewCamera : faceNormals[slot]),slot);
  if (!camera) svg.setAttribute("aria-label", slot < 0 ? "주령구" : `주령구 결과 ${face}`);
}

function dieSVG(label, id = "") {
  return `<svg ${id ? 'id="'+id+'"' : ""} viewBox="0 0 240 206" role="img" aria-label="${label}"></svg>`;
}

function mountDiePanel(root, editor) {
  const actual = S.layout;
  let draft = actual.slice(), selected = -1, pair = null, az = .46, el = .32;
  const model = root.querySelector(".interactive-die svg");
  const views = root.querySelectorAll(".die-views svg");
  const net = root.querySelector(".die-net");
  const detail = root.querySelector(".asset-detail");
  const slots = [...root.querySelectorAll("[data-net-slot]")];
  const save = root.querySelector("[data-save-layout]");
  const currentCamera = () => [Math.cos(el)*Math.sin(az),Math.sin(el),Math.cos(el)*Math.cos(az)];
  function drawModel() {
    renderDie(model,draft,currentCamera(),selected);
  }
  function draw() {
    drawModel();
    renderDieNet(net,draft,selected);
    views.forEach((svg,i) => renderDie(svg,draft,i ? [-1,-1,-1] : [1,1,1],selected));
    slots.forEach((b,i) => {
      b.classList.toggle("selected",i === selected);
      b.classList.toggle("adjacent",selected >= 0 && neighbors[selected].includes(i));
      b.setAttribute("aria-pressed",String(i === selected));
      const name = draft[i];
      b.innerHTML = artwork("faces/"+faceIds[faceNames.indexOf(name)],"item-art")
        + `<span>${esc(name)}</span>`
        + (editor ? '<span class="face-drag-handle" aria-hidden="true">⠿</span>' : "");
    });
    if (save) save.disabled = !pair;
  }
  function pickSlot(i) {
    if (editor && selected >= 0 && selected !== i && !pair) {
      pair = [selected,i];
      [draft[selected],draft[i]] = [draft[i],draft[selected]];
    }
    selected = i;
    const name = draft[i];
    const adjacent = neighbors[i].map(j => `${j+1}번 ${draft[j]}`).join(" · ");
    detail.textContent = `${name} · 기본 효과: ${faceEffectDescription(name,0)} · 현재 효과: ${faceEffectDescription(name,faceBonus(name))} · 강화 후 효과: ${faceAvailable(name)?faceEffectDescription(name,faceBonus(name,S.up[name]+1)):"최대 강화"}${editor?" · 위치 "+(i+1)+"번 · 인접: "+adjacent:""}`;
    draw();
  }
  [...views,net].forEach(svg => svg.addEventListener("click",e => {
    const face = e.target.closest("[data-slot]");
    if (face) pickSlot(Number(face.dataset.slot));
  }));
  let drag;
  model.addEventListener("pointerdown",e => {
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,az,el,slot:e.target.closest("[data-slot]")?.dataset.slot};
    model.setPointerCapture(e.pointerId);
  });
  model.addEventListener("pointermove",e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (Math.hypot(dx,dy) < 5 && !drag.moved) return;
    drag.moved = true;
    az = drag.az + dx*.015;
    el = Math.max(-1.52,Math.min(1.52,drag.el-dy*.015));
    drawModel();
  });
  model.addEventListener("pointerup",e => {
    if (drag?.id === e.pointerId && !drag.moved && drag.slot != null) pickSlot(Number(drag.slot));
    drag = null;
  });
  model.addEventListener("pointercancel",() => { drag = null; });
  slots.forEach((button,i) => {
    button.onclick = () => pickSlot(i);
    if (!editor) return;
    let start;
    button.onpointerdown = e => {
      start = {id:e.pointerId,x:e.clientX,y:e.clientY};
      button.setPointerCapture(e.pointerId);
    };
    button.onpointercancel = () => { start = null; };
    button.onpointerup = e => {
      if (start?.id === e.pointerId && Math.hypot(e.clientX-start.x,e.clientY-start.y) > 10) {
        const target = document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-net-slot]");
        if (!pair && target && target !== button) {
          selected = i;
          pickSlot(Number(target.dataset.netSlot));
        }
        button.onclick = () => {};
        setTimeout(() => { button.onclick = () => pickSlot(i); },0);
      }
      start = null;
    };
  });
  if (editor) {
    save.onclick = () => { if (pair) confirmSwap(editor,...pair); };
    root.querySelector("[data-reset-layout]").onclick = () => {
      pair = null;
      draft = actual.slice();
      selected = -1;
      detail.textContent = "저장된 배치로 되돌렸습니다.";
      draw();
    };
  }
  draw();
}

function dieManager(editor = "") {
  return `<div class="die-manager" data-die-editor="${editor}">
    <div class="interactive-die">${dieSVG("드래그하여 회전하는 주령구")}</div>
    <p class="asset-detail" aria-live="polite">주령구를 드래그하여 회전하고 면을 눌러 각인을 확인하십시오.</p>
    <details${editor ? " open" : ""}><summary>전개도 · 전체 14면</summary>
      <svg class="die-net" viewBox="-4.8 -4.8 10.9 10.9" role="img" aria-label="주령구 14면 전개도"></svg>
      <div class="die-views">${dieSVG("주령구 앞면 투영")}${dieSVG("주령구 뒷면 투영")}</div>
      <div class="die-slots">${faceNormals.map((_,i) => `<button type="button" data-net-slot="${i}"></button>`).join("")}</div>
    </details>
    ${editor ? '<div class="buttons"><button class="action primary" data-save-layout disabled>변경 사항 확인 및 저장</button><button class="action" data-reset-layout>저장된 배치로 초기화</button></div>' : ""}
  </div>`;
}

app.addEventListener("toggle",e => {
  if (e.target.matches(".dice-panel") && e.target.open) {
    const root = e.target.querySelector(".die-manager");
    if (root && !root.dataset.mounted) {
      mountDiePanel(root);
      root.dataset.mounted = "true";
    }
  }
},true);
app.addEventListener("click",e => {
  const button = e.target.closest("[data-gem]");
  if (!button) return;
  const gem = gemPool[Number(button.dataset.gem)];
  const level = S.gems.filter(n => n === gem.name).length;
  const desc = button.closest(".sword-panel").querySelector("output");
  desc.textContent = `${gem.name} +${level} · 강화 1회 효과: ${gem.desc}`;
});

const monsterIds = new Map([
  ["광인", "madman"],
  ["도깨비불", "wisp"],
  ["귀태", "gwitae"],
  ["아귀", "hungry_ghost"],
  ["서생원", "rat_scholar"],
  ["성성이", "white_eared_ape"],
  ["달걀귀신", "egg_ghost"],
  ["육손이", "six_fingers"],
  ["파계승", "apostate"],
  ["처녀귀신", "white_ghost"],
  ["지네 요괴", "centipede"],
  ["원귀", "vengeful_faces"],
  ["타락한 무당", "fallen_shaman"],
  ["괴목", "twisted_tree"],
  ["삼시충", "corpse_worm"],
  ["목매", "root_spirit"],
  ["인면조", "human_bird"],
  ["역귀", "plague_wraith"],
  ["어둑시니", "shadow"],
  ["불여우", "fire_fox"],
  ["독각귀", "one_horn"],
  ["불가사리", "iron_eater"],
  ["타락한 화랑", "fallen_hwarang"],
  ["구미호", "nine_tails"],
  ["강철이", "gangcheori"],
  ["묘두사", "tiger_serpent"],
  ["나찰", "rakshasa"],
  ["두억시니", "dueoksini"],
  ["구반다", "kumbhanda"],
  ["야차", "yaksha"],
  ["부단나", "putana"],
  ["독룡", "poison_dragon"],
  ["길달", "gildal"],
  ["지귀", "jigwi"],
  ["귀왕", "ghost_king"],
  ["백골장군", "bone_general"],
  ["라후", "rahu"],
  ["아수라", "asura"],
  ["이무기", "imugi"],
  ["토생원", "rabbit_merchant"],
]);

const sceneIds = new Map([
  ["마굴","descent"],["잊혀진 마을","village"],["사당","shrine"],["영천","spring"],["희미한 빛","faint_light"],
  ["잊힌 보따리","bundle"],["객잔","inn"],["부적방","talisman_shop"],["대장간","smithy"],["각인방","engraving"]
]);
const itemIds = new Map([
  ["호신부","shield"],["발화부","fire"],["독무부","poison"],["화랑패","hwarang"],
  ...rareGoods.map(g => [g.name,g.id])
]);
const battleBackgroundRules = {
  monsters: new Map([["어둑시니","abstract_ink"]]),
  encounters: new Map([["shrine","shrine"],["guardian","shrine"],["boss","shrine"]]),
  habitats: new Map([
    ...["광인","귀태","달걀귀신","파계승","처녀귀신","원귀","타락한 무당","괴목","목매","역귀","타락한 화랑"].map(name=>[name,"ruined_village"]),
    ...["도깨비불","아귀","서생원","성성이","육손이","지네 요괴","삼시충","인면조","불여우","독각귀","불가사리","구미호","강철이","묘두사","나찰","토생원"].map(name=>[name,"cave_corridor"])
  ]),
  fallback: "abstract_ink"
};

function chooseBattleBackground(enemy,encounter) {
  return battleBackgroundRules.monsters.get(enemy.name)
    ?? battleBackgroundRules.encounters.get(encounter)
    ?? battleBackgroundRules.habitats.get(enemy.name)
    ?? battleBackgroundRules.fallback;
}

function monsterArt(name) {
  return monsterIds.has(name) ? "monsters/"+monsterIds.get(name) : "";
}
function sceneArt(title) {
  if (sceneIds.has(title)) return "scenes/"+sceneIds.get(title);
  if (["뜻밖의 상인","토생원","토생원의 보따리"].includes(title)) return monsterArt("토생원");
  if (itemIds.has(title)) return "items/"+itemIds.get(title);
  return "";
}
function labelArt(label) {
  for (const [name,id] of itemIds) {
    if (label.startsWith(name)) return artwork("items/"+id,"item-art");
  }
  for (const gem of gemPool) {
    if (label.startsWith(gem.name)) return gemImage(gem.name);
  }
  if (label.startsWith("혼백 +")) return artwork("items/soul","item-art soul-art");
  if (label === "공격" || label === "방어") return statIcon(label);
  if (/^(나아간다|더 깊은 곳으로|지나친다|떠난다|마을을 떠난다)/.test(label)) return statIcon("이동");
  if (/^(객잔|휴식|숙박|식사|샘물을 마신다)/.test(label)) return statIcon("휴식");
  if (/^(보따리를 살펴본다|살펴본다)/.test(label)) return statIcon("탐험");
  if (/^(검을 거두지 않는다|공격한다)/.test(label)) return statIcon("전투");
  if (label.startsWith("부적방")) return artwork("items/shield","item-art");
  if (label.startsWith("대장간")) return gemImage("무곡석");
  if (label.startsWith("주령구")) return statIcon("주령구");
  const face = faceNames.find(name => label.startsWith(name+" ·"));
  if (face) return faceIcon(face);
  return "";
}
const systemIcons = {
  "체력":"health", "최대 체력":"health", "공격":"attack", "공격력":"attack",
  "방어":"defense", "방어력":"defense", "보호막":"ward", "방어 무시":"pierce",
  "상태이상 피해":"burn", "부적 효과":"talisman_power", "강화":"increase",
  "약화":"decrease", "회피":"evade", "반격":"counter", "회복":"heal",
  "정화":"cleanse", "부적 회복":"restore_talisman", "세트":"set", "잠금":"lock",
  "중독":"poison", "화상":"burn", "출혈":"bleed", "저주":"curse",
  "쇠약":"weakness", "혼란":"confusion", "칠성석":"seven_stars",
  "전투":"battle", "장비 정보":"inventory", "탐험":"explore", "이동":"move",
  "휴식":"rest", "승리":"victory", "패배":"defeat", "재도전":"retry"
};
function faceIcon(name) {
  const index = faceNames.indexOf(name);
  return index < 0 ? "" : artwork("faces/"+faceIds[index],"stat-icon engraving-icon");
}
function statIcon(name) {
  if (["혼백","혼백 획득"].includes(name)) return artwork("items/soul","stat-icon soul-art",true);
  if (!name) return "";
  if (name === "사인검") return artwork("items/sword","stat-icon",true);
  if (name === "주령구") return faceIcon("천운");
  if (name === "설정" || name === "봉인") return artwork("growth/seal","stat-icon",true);
  return artwork(systemIcons[name] ? "icons/"+systemIcons[name] : "","stat-icon",true);
}

const setIconNames = {
  attack:"공격력", ward:"방어력", heal:"회복", preserve:"부적 효과", souls:"혼백",
  badGuard:"보호막", bleed:"출혈", burn:"화상", poison:"중독"
};
const resultIcons = {
  천운:["강화"], 강격:["강화"], 연격:["강화"], 파갑:["방어 무시"], 수호:["보호막"],
  회피:["회피","반격"], 회생:["회복"], 정화:["정화"], 영응:["부적 회복"],
  평운:["공격력"], 무운:["공격력"], 실기:["약화"], 액운:["약화"], 흉조:["약화"]
};
const ailmentEffects = {"중독":"poison_cloud","화상":"flame","출혈":"blood"};
const battleEffectFiles = [
  "slash","double_slash","heavy_slash","flame","poison_cloud","blood","ward",
  "evade","counter","heal","cleanse","soul_absorb","elite_aura","talisman_seal"
];
const pendingBattleEffects = new Map();
let effectsLoaded = false;

function prepareBattleEffects() {
  pendingBattleEffects.clear();
  pendingImpact.clear();
  if (effectsLoaded) return;
  effectsLoaded = true;
  for (const id of battleEffectFiles) new Image().src = artRoot+"effects/"+id+".webp";
}

const battleSounds = {
  slash: "sword", double_slash: "sword", heavy_slash: "impact", counter: "sword",
  ward: "protect", evade: "evade", heal: "restore", cleanse: "restore",
  soul_absorb: "spirit", talisman_seal: "talisman"
};

function queueBattleEffect(id, side = "enemy", cue = battleSounds[id]) {
  if (!id) return;
  const key = side+":"+id;
  if (pendingBattleEffects.get(key)?.cue !== "critical") pendingBattleEffects.set(key,{id,side,cue});
}

function renderBattleEffects() {
  const layer = app.querySelector(".battle-effects");
  if (!layer) return;
  let step = 0;
  for (const {id,side,cue} of pendingBattleEffects.values()) {
    if (cue && !(id === "slash" && side === "player")) {
      sound(cue, id === "heavy_slash" ? 1 : 0.83);
      if (id === "double_slash") {
        const turn = epoch;
        setTimeout(() => { if (turn === epoch) sound("sword", 0.62, 1.06); }, 125);
      }
    }
    const effect = new Image();
    effect.alt = "";
    effect.className = "battle-fx fx-"+side+" fx-"+id;
    effect.src = artRoot+"effects/"+id+".webp";
    const delay = Math.min(step++*58,174);
    effect.style.animationDelay = delay+"ms";
    layer.append(effect);
    setTimeout(() => effect.remove(),520+delay);
  }
  pendingBattleEffects.clear();
  showBattleImpact(layer.closest(".battle-screen"));
}

const battleMonsterSize = {small:70,medium:88,large:100};
// [size class, horizontal offset %, vertical offset %], relative to the image box.
const battleMonsterArt = {
  madman:["medium",0,0], wisp:["small",0,-8], gwitae:["small",0,-5],
  hungry_ghost:["small",0,0], rat_scholar:["medium",0,0], white_eared_ape:["medium",0,0],
  egg_ghost:["medium",0,0], six_fingers:["large",0,0], apostate:["medium",0,0],
  white_ghost:["medium",0,0], centipede:["large",0,0], vengeful_faces:["medium",0,-3],
  fallen_shaman:["medium",0,0], twisted_tree:["large",0,0], corpse_worm:["medium",0,0],
  root_spirit:["large",0,0], human_bird:["large",0,0], plague_wraith:["medium",0,0],
  shadow:["large",0,0], fire_fox:["medium",0,0], one_horn:["large",0,0],
  iron_eater:["large",0,0], fallen_hwarang:["medium",0,0], nine_tails:["large",0,0],
  gangcheori:["large",0,0], tiger_serpent:["large",0,0], rakshasa:["large",0,0],
  dueoksini:["large",0,0], kumbhanda:["large",0,0], yaksha:["large",0,0],
  putana:["large",0,0], poison_dragon:["large",0,0], gildal:["large",0,0],
  jigwi:["large",0,0], ghost_king:["large",0,0], bone_general:["large",0,0],
  rahu:["large",0,0], asura:["large",0,0], imugi:["large",0,0],
  rabbit_merchant:["medium",0,0]
};

function monsterVisual(path) {
  const [size,x,y]=battleMonsterArt[path.split("/").at(-1)] || ["medium",0,0];
  return {scale:battleMonsterSize[size],x,y};
}

const battleStatusDetails = {
  "중독":"턴 종료 처리에서 현재 스택에 비례한 피해를 입고 스택이 1 줄어듭니다.",
  "화상":"턴 종료 처리에서 피해를 입고 스택이 1 줄어듭니다. 보호막이 화상 피해를 먼저 흡수합니다.",
  "출혈":"행동 직전에 현재 스택에 비례한 피해를 입고 스택이 1 줄어듭니다.",
  "저주":"적의 공격을 받으면 받는 피해가 스택당 5% 증가합니다. 증가량의 상한은 75%입니다.",
  "쇠약":"공격 피해가 스택당 5% 감소합니다. 감소량의 상한은 75%입니다.",
  "혼란":"공격이 스택당 5% 확률로 실패합니다. 확률 상한은 75%입니다.",
  "보호막":"들어오는 공격 피해와 화상 피해를 먼저 흡수합니다. 흡수한 피해만큼 보호막이 줄어듭니다."
};
function battleStatuses(target,owner) {
  const statuses=target.statuses.slice();
  if(target.guard>0)statuses.push({name:"보호막",stacks:target.guard});
  return `<div class="battle-status-row" aria-label="${owner==="player"?"플레이어":"몬스터"} 상태">
   ${statuses.map(({name,stacks})=>`<button type="button" class="battle-status-badge" data-battle-status="${esc(name)}" data-owner="${owner}" data-stacks="${stacks}" aria-haspopup="dialog" aria-label="${esc(name)} ${stacks}">${statIcon(name)}<b>${stacks}</b></button>`).join("")}
  </div>`;
}
function showBattleStatus(button) {
  const dialog=button.closest(".battle-screen").querySelector(".battle-status-dialog");
  const {battleStatus:name,stacks,owner}=button.dataset;
  const enemyModifier=owner==="enemy" && ["저주","쇠약","혼란"].includes(name);
  dialog.querySelector("h2").innerHTML=statIcon(name)+esc(name)+" · "+(name==="보호막"?stacks:stacks+"스택");
  dialog.querySelector("p").textContent=enemyModifier
    ?"몬스터에게 적용된 스택입니다. 이 상태의 공격·피격 보정은 플레이어에게 적용되며, 몬스터의 스택은 턴 진행에 따라 줄어듭니다."
    :battleStatusDetails[name];
  dialog.showModal();
  sound("paper");
}

const pendingImpact = new Map();
function queueImpact(side,heavy=false) {
  pendingImpact.set(side,heavy || pendingImpact.get(side));
}
function showBattleImpact(battle) {
  for(const [side,heavy] of pendingImpact){
    const node=side==="player"?battle:battle.querySelector(".monster-art");
    if(!node)continue;
    if (side === "player") sound("impact", heavy ? 1 : 0.76, heavy ? 0.93 : 1);
    const impact=side==="player"?"hit-player":"hit-monster";
    node.classList.add(impact);
    if(heavy)node.classList.add("heavy-hit");
    setTimeout(()=>node.classList.remove(impact,"heavy-hit"),370);
  }
  pendingImpact.clear();
}
