// Огторгуйн харагдац 3D — 2D модноос тусдаа, бие даасан модуль.
// 2D tree_client.js-д ямар ч өөрчлөлт оруулахгүй. Зөвхөн /api/state-ийг уншина.
// Оноо товчоор нээгдэж, дахин товчлоход хаагдана.
import * as THREE from 'https://esm.sh/three@0.179.1';
import ForceGraph3D from 'https://esm.sh/3d-force-graph@1.80.2?deps=three@0.179.1';
import SpriteText from 'https://esm.sh/three-spritetext@1.10.0?deps=three@0.179.1';

const BG = '#0B1120';
const C_MALE = '#38BDF8';
const C_FEMALE = '#FBBF24';
const C_SELF = '#34D399';
const C_LINK = '#F59E0B';

let graph = null;
let host = null;
let resizeHandler = null;

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function displayName(m) {
  return String(m.name || m.full_name || ('#' + m.id)).trim();
}

// Харьцааны нэршил — шууд холбоос дээр тулгуурлана (хүү/охин, ах/эгч гэх мэт).
function buildNodesAndLinks(state, selfId) {
  const members = state.members || [];
  const links = state.links || [];
  const byId = new Map(members.map(m => [m.id, m]));
  const parentsOf = new Map();
  for (const l of links) {
    if (l.t === 'c') {
      if (!parentsOf.has(l.c)) parentsOf.set(l.c, []);
      parentsOf.get(l.c).push(l.p);
    }
  }
  const relOf = (m) => {
    if (m.id === selfId) return 'Би';
    const ps = parentsOf.get(m.id) || [];
    const selfParents = parentsOf.get(selfId) || [];
    if (selfParents.includes(m.id)) return m.sex === 'f' ? 'Ээж' : 'Аав';
    if (ps.some(p => selfParents.includes(p))) return m.sex === 'f' ? 'Эгч/Дүү (охин)' : 'Ах/Дүү (хүү)';
    if (ps.includes(selfId)) return m.sex === 'f' ? 'Охин' : 'Хүү';
    return m.sex === 'f' ? 'Эмэгтэй' : 'Эрэгтэй';
  };
  const nodes = members.map(m => ({
    id: m.id,
    name: displayName(m),
    fullName: String(m.name || '').trim(),
    birth: String(m.birth_year || m.birth_date || '').slice(0, 4),
    photo: m.photo || '',
    rel: relOf(m),
    sex: m.sex,
    self: m.id === selfId
  }));
  const gLinks = [];
  for (const l of links) {
    if (l.t === 'c' && byId.has(l.p) && byId.has(l.c)) gLinks.push({ source: l.p, target: l.c });
    else if (l.t === 's' && byId.has(l.a) && byId.has(l.b)) gLinks.push({ source: l.a, target: l.b });
  }
  return { nodes, links: gLinks };
}

function nodeColor(n) {
  if (n.self) return C_SELF;
  return n.sex === 'f' ? C_FEMALE : C_MALE;
}

function makeNodeObject() {
  return (n) => {
    const group = new THREE.Group();
    const r = n.self ? 9 : 6;
    const geo = new THREE.SphereGeometry(r, 24, 24);
    const mat = new THREE.MeshStandardMaterial({
      color: nodeColor(n),
      emissive: nodeColor(n),
      emissiveIntensity: 0.55,
      roughness: 0.35
    });
    group.add(new THREE.Mesh(geo, mat));
    if (n.self) {
      const ringGeo = new THREE.RingGeometry(r + 2.5, r + 3.6, 48);
      const ringMat = new THREE.MeshBasicMaterial({ color: C_SELF, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
      group.add(new THREE.Mesh(ringGeo, ringMat));
    }
    // Нэр/харьцааг бөмбөлгийн дээр label-ээр харуулна. Label-ийг анх нээхэд
    // үүсгэхгүй (352 sprite нэг дор зурахад дэлгэц хоосон болдог), харин
    // шаардлагатай үед л updateLabels() үүсгэнэ.
    group.userData = { n, r, labels: null };
    return group;
  };
}

const LABEL_MAX = 20;

function addLabels(g) {
  const { n, r } = g.userData;
  const title = new SpriteText(n.name, 5, '#F8FAFC');
  title.fontWeight = '600';
  title.position.y = r + 9;
  const sub = new SpriteText(n.rel, 3.4, '#94A3B8');
  sub.position.y = r + 4;
  g.add(title, sub);
  g.userData.labels = [title, sub];
}

// Камер ойртсон үед хамгийн ойр LABEL_MAX гишүүний нэр харагдана;
// hover/дарсан гишүүний нэр үргэлж харагдана. Бусад үед label алга.
function updateLabels(camPos) {
  const nodes = graph.graphData().nodes;
  const zoomed = camPos.length() < CLOSE_DIST;
  const near = new Set();
  if (zoomed) {
    nodes.filter(n => n.x != null)
      .map(n => ({ n, d: (n.x - camPos.x) ** 2 + (n.y - camPos.y) ** 2 + (n.z - camPos.z) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, LABEL_MAX)
      .forEach(o => near.add(o.n));
  }
  for (const n of nodes) {
    const g = n.__threeObj;
    if (!g || !g.userData) continue;
    const want = n === cardNode || near.has(n);
    if (!want && !g.userData.labels) continue;
    if (want && !g.userData.labels) addLabels(g);
    g.userData.labels.forEach(s => { s.visible = want; });
  }
}

function ensureHost() {
  if (host) return host;
  host = document.createElement('div');
  host.id = 'tree3d';
  host.setAttribute('aria-label', 'Огторгуйн харагдац 3D');
  const top = (document.getElementById('top') || {}).offsetHeight || 56;
  host.style.cssText = 'position:fixed;left:0;right:0;bottom:0;top:' + top + 'px;z-index:40;background:' + BG + ';display:none;';
  document.body.appendChild(host);
  return host;
}

async function build(state, selfId) {
  const el = ensureHost();
  const { nodes, links } = buildNodesAndLinks(state, selfId);
  if (!nodes.length) {
    el.innerHTML = '<div style="color:#94A3B8;font:15px system-ui;padding:24px">Мод хоосон байна</div>';
    return;
  }
  el.innerHTML = '';
  graph = ForceGraph3D({ controlType: 'orbit' })(el)
    .backgroundColor(BG)
    .graphData({ nodes, links })
    .nodeId('id')
    .nodeLabel(n => esc(n.name) + ' — ' + esc(n.rel))
    .nodeThreeObject(makeNodeObject())
    .nodeThreeObjectExtend(false)
    .linkColor(() => C_LINK)
    .linkWidth(0.6)
    .linkOpacity(0.7)
    .linkDirectionalParticles(2)
    .linkDirectionalParticleSpeed(0.006)
    .linkDirectionalParticleWidth(1.6)
    .linkDirectionalParticleColor(() => C_LINK);
  graph.d3Force('charge').strength(-180);
  graph.width(el.clientWidth).height(el.clientHeight);
  resizeHandler = () => graph && graph.width(el.clientWidth).height(el.clientHeight);
  window.addEventListener('resize', resizeHandler);
  attachCard(el);
}

// Хөвөгч профайл карт — зөвхөн hover/дарсан үед эсвэл камер ойр байхад харагдана.
let card = null;
let cardNode = null;
let pinned = false;
let hovering = false;
let cardLoop = null;
const CLOSE_DIST = 160;

function attachCard(el) {
  if (card) card.remove();
  card = document.createElement('div');
  card.style.cssText = 'position:absolute;display:none;pointer-events:none;z-index:5;min-width:170px;max-width:220px;padding:10px 12px 10px 10px;border-radius:12px;background:rgba(15,23,42,0.92);border:1px solid #334155;box-shadow:0 8px 24px rgba(0,0,0,0.45);color:#F8FAFC;font:13px system-ui,sans-serif;transform:translate(14px,-50%);';
  el.appendChild(card);
  graph.onNodeHover(n => { hovering = !!n; if (!pinned) setCard(n); });
  // hover-оос гарах үед карт хаагдана (зурагт ойртсон, хүлээн авсан бол нээлттэй үлдэнэ)
  graph.onNodeClick(n => { pinned = true; setCard(n); if (typeof window.__detail === 'function') window.__detail(n.id); });
  graph.onBackgroundClick(() => { pinned = false; setCard(null); });
  let frame = 0;
  const tick = () => {
    if (!graph || !card) return;
    const camDist = graph.camera().position.length();
    if (++frame % 10 === 0) updateLabels(graph.camera().position);
    const show = cardNode && (pinned || hovering || camDist < CLOSE_DIST) && cardNode.x != null;
    if (!show) { card.style.display = 'none'; }
    else {
      const p = graph.graph2ScreenCoords(cardNode.x, cardNode.y, cardNode.z);
      card.style.display = 'block';
      card.style.left = p.x + 'px';
      card.style.top = p.y + 'px';
    }
    cardLoop = requestAnimationFrame(tick);
  };
  if (cardLoop) cancelAnimationFrame(cardLoop);
  cardLoop = requestAnimationFrame(tick);
}

function setCard(n) {
  if (!card) return;
  if (!n) { if (!pinned) cardNode = null; return; }
  cardNode = n;
  const photo = n.photo
    ? '<img src="' + esc(n.photo) + '" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid ' + nodeColor(n) + ';flex:0 0 52px">'
    : '<div style="width:52px;height:52px;border-radius:50%;background:' + nodeColor(n) + ';color:#0B1120;font:700 20px system-ui;display:flex;align-items:center;justify-content:center;flex:0 0 52px">' + esc((n.fullName || n.name || '?').charAt(0)) + '</div>';
  card.innerHTML = '<div style="display:flex;gap:10px;align-items:center">' + photo +
    '<div style="min-width:0"><div style="font-weight:700;font-size:14px;line-height:1.25">' + esc(n.fullName || n.name) + '</div>' +
    '<div style="color:#94A3B8;margin-top:3px">' + (n.birth ? 'Төрсөн он: ' + esc(n.birth) : 'Төрсөн он: —') + '</div></div></div>';
}

async function fetchState() {
  const r = await fetch('/api/state', { credentials: 'same-origin' });
  if (!r.ok) throw new Error('state ' + r.status);
  return r.json();
}

export async function show3D(selfId) {
  const el = ensureHost();
  el.style.display = 'block';
  if (!graph) {
    const state = await fetchState();
    await build(state, selfId != null ? selfId : (state.viewer && state.viewer.member_id) || null);
  }
}

export function hide3D() {
  if (host) host.style.display = 'none';
}

export function is3DOpen() {
  return !!host && host.style.display === 'block';
}

window.__tree3d = { show: show3D, hide: hide3D, isOpen: is3DOpen };
