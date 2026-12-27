// Ligação com o RoAvatar-Renderer, usada pelo boneco e pela prévia do painel.
import { API, FLAGS, OutfitModel, fileMeshToTHREEGeometry } from 'roavatar-renderer';
import { MeshStandardMaterial, Mesh, SRGBColorSpace, Texture } from 'three';

export function connect(bridge) {
  // Toda a rede passa pelo processo principal, que só deixa ler dados de avatar.
  FLAGS.FETCH_FUNC = async (input, init = {}) => {
    const r = await bridge.request(String(input), { method: init.method || 'GET', format: new Headers(init.headers).get('roblox-assetformat') || undefined });
    return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, headers: { 'content-type': r.type } });
  };
  FLAGS.IMAGE_FUNC = async (url) => {
    if (!url.startsWith('http')) return url;
    const r = await bridge.request(url, { method: 'GET' });
    return URL.createObjectURL(new Blob([r.body], { type: r.type }));
  };
  FLAGS.ONLINE_ASSETS = !window.TEST_ASSETS;
  if (window.TEST_ASSETS) { FLAGS.ASSETS_PATH = window.TEST_ASSETS + 'rbxasset/'; FLAGS.RIG_PATH = window.TEST_ASSETS; }
  FLAGS.AUDIO_ENABLED = false; // emotes com som ficam mudos
  FLAGS.GEAR_ENABLED = false;
}

const PACK = ['ClimbAnimation', 'FallAnimation', 'IdleAnimation', 'JumpAnimation', 'RunAnimation', 'SwimAnimation', 'WalkAnimation'];

export async function fetchModel({ userId, own }) {
  const model = window.TEST_ASSETS ? window.TEST_MODEL(OutfitModel) : await API.Avatar.GetUserAvatarModel(userId);
  if (!(model instanceof OutfitModel)) throw Object.assign(new Error('avatar'), { status: model?.status ?? 0 });
  model.background = undefined;
  const emotes = own ? [...model.emotes.values()].map((e) => ({ id: String(e.id), name: e.name })) : [];
  if (!own) for (const t of PACK) model.outfit.removeAssetType(t); // animações equipadas só valem para a própria conta
  return { model, emotes };
}

// Malha + textura públicas da loja de criadores. Nenhum script vem junto.
export async function loadMesh(meshId, textureId, { color = 0xffffff, roughness = 0.55, metalness = 0.15 } = {}) {
  const file = await API.Asset.GetMesh(`rbxassetid://${meshId}`);
  if (file instanceof Response) throw new Error('malha ' + meshId);
  const material = new MeshStandardMaterial({ color, roughness, metalness });
  if (textureId) {
    const image = await API.Generic.LoadImage(`rbxassetid://${textureId}`);
    if (image) { material.map = new Texture(image); material.map.colorSpace = SRGBColorSpace; material.map.needsUpdate = true; }
  }
  const mesh = new Mesh(fileMeshToTHREEGeometry(file, false), material);
  mesh.frustumCulled = false;
  return mesh;
}
