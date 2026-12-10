export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** The kind of picture the bytes really are (by their first bytes, not by a file name or what the sender says), or null for anything else. */
export const sniffImageType = (bytes: ArrayBuffer): ImageType | null => {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
};

/** The same picture labelled with the type it really is (a file called .png that is a JPEG is a JPEG). */
export const withRealType = async (file: Blob): Promise<Blob> => {
  const real = sniffImageType(await file.slice(0, 12).arrayBuffer());
  if (!real) throw new Error('Only PNG, JPEG or WebP pictures can be added');
  return real === file.type ? file : new Blob([file], { type: real });
};
