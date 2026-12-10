/**
 * Character prompts that work well as a rig source. They are English on purpose (image models follow detailed English
 * best), always describe the same things in the same order (hair, eyes and face, outfit top to bottom, accessories),
 * and leave out the pose, the lighting and the background: `buildPrototypePrompt` adds the front view, arms down,
 * even lighting and white background that make a picture easy to split.
 */
export const DEFAULT_PROMPT =
  'A cute girl with long black hair in high twin tails with soft pink inner-colour streaks and long loose strands, black satin ribbons at the roots of the tails, straight blunt bangs; large round crimson-pink eyes with layered highlights, light pink blush, a soft shy smile. She wears a dusty-pink blouse with a frilled collar and puffy sleeves, a black heart brooch with a black ribbon bow at the chest, black suspenders, a black choker, a black high-waisted pleated skirt with a lace hem and small ribbon accents, black opaque tights and black Mary Jane shoes.';

export const IDEA_PROMPTS: Record<string, string> = {
  kendo:
    'A calm determined girl with a long black high ponytail tied with a red silk ribbon, side-swept bangs and a few loose strands framing her face; sharp steel-grey eyes with a clear highlight, a steady closed-mouth expression. She wears a deep navy indigo kendo jacket with white stitching and a wide white sash tied at the waist, wide navy hakama with crisp vertical pleats, white tabi socks and straw zori sandals, a bamboo shinai held low at her side.',
  maid:
    'A gentle cat-eared girl with short fluffy white hair with a soft bob cut and white cat ears with pink inner fur, a small fluffy tail; big sky-blue eyes with sparkling highlights, light blush. She wears a classic black-and-white maid dress with a puffed short-sleeve bodice, a white lace-trimmed apron with a bow at the back, a white frilled headdress, a black choker with a small golden bell, white thigh-high stockings with lace tops and black platform Mary Jane shoes.',
  witch:
    'An elegant young witch with very long straight silver hair with a blunt fringe and thin side locks, violet eyes with star-shaped highlights, a quiet confident look. She wears a wide-brimmed deep-purple pointed hat with a silver buckle, a flowing midnight-purple cape fastened with a crescent-moon brooch, a black fitted dress embroidered with small silver stars and a layered ruffled hem, black over-knee stockings and lace-up ankle boots, a slim wooden wand at her side.',
  pilot:
    'A spirited mecha pilot girl with short messy red hair and a pair of small headset earpieces, bright amber-orange eyes, a confident smirk. She wears a white skin-tight flight suit with orange panel lines and a high collar, black fingerless gloves, black knee and shin guards, orange-and-white armoured boots, a small chest badge and a thin utility belt.',
  idol:
    'A cheerful idol girl with long light-blue hair in two loose side braids tied with white ribbons and a sparkling star hair clip, big rose-pink eyes with star-shaped highlights, a bright smile. She wears a white stage dress with blue trim, a layered tulle skirt with a sparkling hem, a blue ribbon choker, short white gloves, white knee-high socks and sparkly blue stage boots.',
  miko:
    'A serene shrine maiden with long glossy black hair with straight blunt bangs and long side locks, tied low with a red cord and white paper ties; deep ruby-red eyes, a calm gentle expression. She wears a white haori-style kimono top with wide sleeves and red trim, a vivid red hakama with a white obi-like waist band, white tabi socks and red-strapped zori sandals, a small bell charm at the waist.',
  cyber:
    'An edgy street-style girl with short layered black hair with neon-green streaks, an asymmetric fringe, golden eyes with thin sharp highlights, a cool half-smile. She wears an oversized black hoodie with glowing neon-green circuit lines and a half-open zip, a black crop top, techwear cargo shorts with straps and buckles, a black choker with a small LED, fishnet stockings and chunky black platform sneakers with neon soles.',
  elf:
    'A graceful forest elf with very long pale-green hair braided with tiny white flowers and leaves, long pointed ears with a small silver ear cuff, big emerald eyes with soft highlights, a dreamy gentle smile. She wears a flowing white-and-leaf-green layered gown with sheer sleeves and vine embroidery, a brown leather belt with a small pouch, a leaf-shaped silver brooch at the collar, and soft green leather boots.',
};
