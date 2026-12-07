// === FILE: src/lib/sprite-art.ts ===
// Loads the hand-drawn PNG sprites from src/assets/sprites and draws them on the game canvas.
//
// How it fits in: every draw helper here returns true when it drew the picture and false when it could not
// (picture still loading, missing, or switched off). The callers in Pixel-skins.ts then fall back to the
// original letter-grid art, so the game never breaks because of a picture.
//
// Try things without rebuilding by adding these to the page address:
//   ?art=off   show the original grid art (to compare old and new)
//   ?bgpx=3    background pixel size: 1 = smooth, 2 = same squares as the characters, 3 or 4 = chunkier

const spriteUrls = import.meta.glob<string>("../assets/sprites/*.{png,jpg}", {
  eager: true,
  query: "?url",
  import: "default",
});

type Sprite = {
  img: HTMLImageElement;
  cache: Map<string, HTMLCanvasElement>;
};

const sprites = new Map<string, Sprite>();

function readOption(name: string): string | null {
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
}

const ART_ENABLED = readOption("art") !== "off";
const BACKGROUND_PIXEL = Math.min(6, Math.max(1, Math.round(Number(readOption("bgpx")) || 2)));

/**
 * On-screen height of the player in game pixels. 28 is exactly how tall the grid player was (14 rows of 2 px),
 * so the rooms, walls, preview boxes and hit areas all still fit. (36 would give perfectly even 2 px squares
 * for his 18-square drawing, but it makes every character bigger than the game was built for.)
 */
export const PLAYER_ART_HEIGHT = 28;
/** Decided in the size check: normal enemies are the player's height, small ones 0.6x, bosses 1.5x. */
export const ENEMY_ART_HEIGHT = PLAYER_ART_HEIGHT;
export const SMALL_ENEMY_ART_HEIGHT = Math.round(PLAYER_ART_HEIGHT * 0.6);
export const BOSS_ART_HEIGHT = Math.round(PLAYER_ART_HEIGHT * 1.5);

// The big pictures (room backgrounds and doors, the .jpg files) wait here until the game first asks for them,
// so a player only downloads the sectors they actually reach.
const waitingUrls = new Map<string, string>();

function startLoading(name: string, url: string) {
  const img = new Image();
  img.onload = () => {
    sprites.set(name, { img, cache: new Map() });
  };
  img.src = url;
}

// The small character pictures start loading as soon as this file is imported.
// Until a picture has arrived the game shows the grid art.
if (ART_ENABLED && typeof Image !== "undefined") {
  for (const [path, url] of Object.entries(spriteUrls)) {
    const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.(png|jpg)$/, "");
    if (path.endsWith(".jpg")) waitingUrls.set(name, url);
    else startLoading(name, url);
  }
}

/** A big picture by name. The first time it is asked for, its download starts and undefined comes back. */
function bigPicture(name: string): Sprite | undefined {
  const ready = sprites.get(name);
  if (ready) return ready;
  const url = waitingUrls.get(name);
  if (url) {
    waitingUrls.delete(name);
    startLoading(name, url);
  }
  return undefined;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export type SpriteLook = {
  /** Mirror the picture. His art faces LEFT, so pass true when the character should face right. */
  flip?: boolean;
  /** Hit flash: the whole picture turns pale for a moment. */
  flash?: boolean;
  /** Recolour: white parts take this colour, black outlines stay black (used for the player's suits). */
  tint?: string;
};

/** The picture scaled once to the wanted height (with flash or tint applied), kept for later frames. */
function scaled(sprite: Sprite, height: number, look: SpriteLook): HTMLCanvasElement {
  const h = Math.max(1, Math.round(height));
  const key = `${h}|${look.flash ? 1 : 0}|${look.tint ?? ""}`;
  const hit = sprite.cache.get(key);
  if (hit) return hit;
  const c = makeCanvas((sprite.img.naturalWidth * h) / sprite.img.naturalHeight, h);
  const cx = c.getContext("2d")!;
  cx.imageSmoothingEnabled = false; // keep his hard pixel edges
  cx.drawImage(sprite.img, 0, 0, c.width, c.height);
  if (look.tint) {
    cx.globalCompositeOperation = "multiply";
    cx.fillStyle = look.tint;
    cx.fillRect(0, 0, c.width, c.height);
    cx.globalCompositeOperation = "destination-in"; // cut back to the character's own shape
    cx.drawImage(sprite.img, 0, 0, c.width, c.height);
  }
  if (look.flash) {
    cx.globalCompositeOperation = "source-atop";
    cx.fillStyle = "rgba(255, 255, 255, 0.72)";
    cx.fillRect(0, 0, c.width, c.height);
  }
  cx.globalCompositeOperation = "source-over";
  sprite.cache.set(key, c);
  return c;
}

/** True once the named picture (for example "player-1") is loaded and art is switched on. */
export function hasSprite(name: string): boolean {
  return sprites.has(name);
}

/** Width of the original picture file in its own pixels, or 0 when it is not loaded. */
export function spriteSourceWidth(name: string): number {
  return sprites.get(name)?.img.naturalWidth ?? 0;
}

/** Height of the original picture file in its own pixels, or 0 when it is not loaded. */
export function spriteSourceHeight(name: string): number {
  return sprites.get(name)?.img.naturalHeight ?? 0;
}

/**
 * Draws a picture standing on (x, feetY): centred sideways, bottom edge on feetY, `height` pixels tall.
 * Works inside a rotated or translated context too (the swords use that).
 */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  feetY: number,
  height: number,
  look: SpriteLook = {},
): boolean {
  const sprite = sprites.get(name);
  if (!sprite) return false;
  const pic = scaled(sprite, height, look);
  const left = Math.round(x - pic.width / 2);
  const top = Math.round(feetY - pic.height);
  if (look.flip) {
    ctx.save();
    ctx.translate(left + pic.width, top);
    ctx.scale(-1, 1);
    ctx.drawImage(pic, 0, 0);
    ctx.restore();
  } else {
    ctx.drawImage(pic, left, top);
  }
  return true;
}

/**
 * Fills the room (w x h) with a background picture. The middle of the picture is used, cut to the room's shape.
 * It is prepared once at the chosen pixel size and then just copied each frame.
 */
export function drawBackgroundArt(ctx: CanvasRenderingContext2D, name: string, w: number, h: number): boolean {
  const sprite = bigPicture(name);
  if (!sprite) return false;
  const key = `bg|${w}|${h}|${BACKGROUND_PIXEL}`;
  let pic = sprite.cache.get(key);
  if (!pic) {
    const iw = sprite.img.naturalWidth;
    const ih = sprite.img.naturalHeight;
    const want = w / h;
    let sx = 0;
    let sy = 0;
    let sw = iw;
    let sh = ih;
    if (iw / ih > want) {
      sw = ih * want;
      sx = (iw - sw) / 2;
    } else {
      sh = iw / want;
      sy = (ih - sh) / 2;
    }
    const small = makeCanvas(w / BACKGROUND_PIXEL, h / BACKGROUND_PIXEL);
    const sc = small.getContext("2d")!;
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = "high";
    sc.drawImage(sprite.img, sx, sy, sw, sh, 0, 0, small.width, small.height);
    pic = makeCanvas(w, h);
    const pc = pic.getContext("2d")!;
    pc.imageSmoothingEnabled = false; // blow it up as hard squares
    pc.drawImage(small, 0, 0, w, h);
    sprite.cache.set(key, pic);
  }
  ctx.drawImage(pic, 0, 0);
  return true;
}

/**
 * Draws one part of a big picture: `crop` is [left, top, width, height] as fractions (0 to 1) of the picture.
 * The part is drawn `height` pixels tall with its top at `top`, centred on `centerX`, at the same pixel size
 * as the room backgrounds.
 */
export function drawArtRegion(
  ctx: CanvasRenderingContext2D,
  name: string,
  crop: readonly [number, number, number, number],
  centerX: number,
  top: number,
  height: number,
): boolean {
  const sprite = bigPicture(name);
  if (!sprite) return false;
  const key = `part|${crop.join(",")}|${height}|${BACKGROUND_PIXEL}`;
  let pic = sprite.cache.get(key);
  if (!pic) {
    const sx = crop[0] * sprite.img.naturalWidth;
    const sy = crop[1] * sprite.img.naturalHeight;
    const sw = crop[2] * sprite.img.naturalWidth;
    const sh = crop[3] * sprite.img.naturalHeight;
    const width = (sw / sh) * height;
    const small = makeCanvas(width / BACKGROUND_PIXEL, height / BACKGROUND_PIXEL);
    const sc = small.getContext("2d")!;
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = "high";
    sc.drawImage(sprite.img, sx, sy, sw, sh, 0, 0, small.width, small.height);
    pic = makeCanvas(width, height);
    const pc = pic.getContext("2d")!;
    pc.imageSmoothingEnabled = false;
    pc.drawImage(small, 0, 0, pic.width, pic.height);
    sprite.cache.set(key, pic);
  }
  ctx.drawImage(pic, Math.round(centerX - pic.width / 2), Math.round(top));
  return true;
}
