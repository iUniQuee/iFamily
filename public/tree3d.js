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
    // Нэр + харьцааны нэршил — бөмбөлгийн ДЭЭР байрлана
    const title = new SpriteText(n.name, 5, '#F8FAFC');
    title.fontWeight = '600';
    title.position.y = r + 9;
    group.add(title);
    const sub = new SpriteText(n.rel, 3.4, '#94A3B8');
    sub.position.y = r + 4;
    group.add(sub);
    return group;
  };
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
    .linkDirectionalParticleColor(() => C_LINK)
    .onNodeClick(n => { if (typeof window.__detail === 'function') window.__detail(n.id); });
  graph.d3Force('charge').strength(-180);
  graph.width(el.clientWidth).height(el.clientHeight);
  resizeHandler = () => graph && graph.width(el.clientWidth).height(el.clientHeight);
  window.addEventListener('resize', resizeHandler);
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
