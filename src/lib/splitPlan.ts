import type { ModelPricing } from './imageCost.ts';
import { imageCredits } from './imageCost.ts';

/** Aspect ratios the image model takes, as width / height. */
export const RATIOS = { '1:1': 1, '2:3': 2 / 3, '3:4': 3 / 4 } as const;
export type Ratio = keyof typeof RATIOS;

/** The supported ratio closest to a picture's own, so padding it to that ratio adds as little white as possible. */
export const nearestRatio = (width: number, height: number): Ratio => {
  const r = width / height;
  return (Object.keys(RATIOS) as Ratio[]).reduce((best, k) => (Math.abs(Math.log(r / RATIOS[k])) < Math.abs(Math.log(r / RATIOS[best])) ? k : best));
};

/** The canvas a picture is placed on (centred, white around it) so the image model gets exactly a supported ratio. */
export const paddedSize = (width: number, height: number, ratio: Ratio, maxSide = 2048): { canvasH: number; canvasW: number; scale: number } => {
  const target = RATIOS[ratio];
  let canvasW = Math.max(width, Math.round(height * target));
  let canvasH = Math.max(height, Math.round(width / target));
  const scale = Math.min(1, maxSide / Math.max(canvasW, canvasH));
  canvasW = Math.round(canvasW * scale);
  canvasH = Math.round(canvasH * scale);
  return { canvasH, canvasW, scale };
};

/** Every layer prompt starts the same way: same canvas, same place, transparent everywhere else. */
export const LAYER_PREFIX =
  'Output ONE transparent PNG layer of this illustration for a Live2D rig, same canvas, same position and scale as the input, fully transparent everywhere except the layer, no background. The layer is: ';

/** What each layer is. Written for any character: no hair style or outfit is assumed. */
export const LAYERS = {
  arm_l: 'only the arm on the LEFT side of the image, complete as one piece: the whole sleeve from the shoulder to the cuff and the hand. Nothing else.',
  arm_r: 'only the arm on the RIGHT side of the image, complete as one piece: the whole sleeve from the shoulder to the cuff and the hand. Nothing else.',
  back_hair:
    'the back hair only: all of the hair mass behind the head and body, including any twin tails or long strands falling behind, WITHOUT the front bangs; where the face and neck were, draw the hair mass as a solid shape. No face, no skin, no clothes.',
  body: 'the body and clothes below the head only, WITHOUT the arms and sleeves: collar, upper body, any bow or tie, belt, skirt or trousers, neck, legs, stockings and shoes. No head, no hair, no arms or sleeves; paint naturally and completely what the sleeves and hair covered.',
  front_hair:
    'the front hair only: the crown with its parting, the bangs and the locks of hair that frame the face. No ribbons, no tails, no hair below the shoulders, no face, no skin, no clothes.',
} as const;
export type LayerId = keyof typeof LAYERS;

export interface Tier {
  /** what the picture can do with it */
  id: 'basic' | 'standard' | 'fine';
  /** layers the image model draws (one generation each) */
  layers: LayerId[];
  /** false while the face close-up steps are not built */
  available: boolean;
}

export const TIERS: Tier[] = [
  { available: true, id: 'basic', layers: ['back_hair', 'front_hair', 'body', 'arm_l', 'arm_r'] },
  { available: false, id: 'standard', layers: ['back_hair', 'front_hair', 'body', 'arm_l', 'arm_r'] },
  { available: false, id: 'fine', layers: ['back_hair', 'front_hair', 'body', 'arm_l', 'arm_r'] },
];

/** The image generations a tier costs: one per layer drawn by the model. */
export const tierImages = (tier: Tier): number => tier.layers.length;

/** Credits for a whole split, from the model's live price; undefined while the price is unknown. */
export const tierCredits = (tier: Tier, pricing: ModelPricing | null | undefined, resolution = '2K'): number | undefined => {
  const each = imageCredits(pricing, { inputImages: 1, resolution });
  return each === undefined ? undefined : each * tierImages(tier);
};
