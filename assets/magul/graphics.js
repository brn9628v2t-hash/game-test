"use strict";

const artRoot = "assets/magul/";
const gemIds = ["tamrang","geomun","nokjon","mungok","yeomjeong","mugok","pagun"];
const faceIds = ["fortune","strike","flurry","pierce","guard","evade","recover","cleanse","spirit","calm","still","falter","jinx","omen"];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const gemColors = ["#91a978","#8ba0bc","#c8ac61","#739dc3","#c77d72","#c4c7cb","#a78aba"];

function artwork(file, className = "", eager = false) {
  return file ? `<img class="${className}" src="${artRoot}${file}.webp" alt="" decoding="async"${eager ? "" : ' loading="lazy"'}>` : "";
}

function gemImage(name, className = "item-art") {
  const index = gemPool.findIndex(g => g.name === name);
  return index < 0 ? "" : artwork("gems/" + gemIds[index], className);
}

const pendingGemFlash = new Set();
function swordPanel() {
  const flash = [...pendingGemFlash];
  pendingGemFlash.clear();
  return `<details class="sword-panel"${flash.length ? " open" : ""}><summary>사인검 · 칠성석</summary>
    <div class="sword-stage">${artwork("items/sword","sword-art")}${gemPool.map((g,i) => {
      const level = S.gems.filter(n => n === g.name).length;
      return `<button type="button" class="socket${level ? " active" : ""}${flash.includes(g.name) ? " gem-flash" : ""}" data-gem="${i}" style="--socket-color:${gemColors[i]};--slot-y:${[18.6,24.8,30.8,37.2,43.6,49.6,56][i]}%" aria-label="${g.name} +${level}">${gemImage(g.name)}</button>`;
    }).join("")}</div><output class="asset-detail" aria-live="polite">보석을 선택하면 강화 단계와 효과가 표시됩니다.</output></details>`;
}

const faceEffects = [
  "필중 공격", "강한 일격", "추가 공격", "적 방어력 무시",
  "보호막 획득", "다음 공격 회피 및 반격", "최대 체력 비례 회복", "상태이상 제거",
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
      <text y=".30" class="face-name">${esc(name)}</text>
      <text y=".65" class="face-level">${i+1} · +${S.up[name]}</text>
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
        + `<span>${i+1} · ${esc(name)} +${S.up[name]}</span>`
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
    detail.textContent = `${i+1}번 ${name} +${S.up[name]} · ${faceEffects[faceNames.indexOf(name)]} · ${faceCurrentText(name)} · 인접: ${adjacent}`;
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
  return "";
}
const statPaths = {
  "체력":"M8 14 2.5 8.5C-1 4.5 4.5.5 8 4.6c3.5-4.1 9 .1 5.5 3.9Z",
  "공격":"m3 14 2-2m-3-3 5 5m-2-3L12 3l3-1-1 3-8 7",
  "방어":"M8 2 3 4v4c0 3 2 5 5 7 3-2 5-4 5-7V4Zm0 3v7",
  "중독":"M8 2a5 5 0 0 0-3 9v3h6v-3a5 5 0 0 0-3-9ZM6 8h1m2 0h1",
  "화상":"M9 1c2 5 5 6 5 9a6 6 0 0 1-12 0c0-3 2-5 3-6 0 3 2 3 2 3Z",
  "출혈":"M8 2c2 4 5 7 5 9a5 5 0 0 1-10 0c0-2 3-5 5-9Z",
  "저주":"M2 8 8 3l6 5-6 5ZM8 6v4",
  "쇠약":"M2 5h12m-9 4h6m-4 4h2",
  "속박":"M6 8 4 10a2 2 0 0 0 3 3l3-3m0-2 2-2a2 2 0 0 0-3-3L6 6m0 4 4-4",
  "혼란":"M8 13c-5 0-7-5-4-8 3-3 8-1 8 2 0 2-2 3-3 2s0-2 1-2"
};
function statIcon(name) {
  return `<svg class="stat-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${statPaths[name]}"/></svg>`;
}
