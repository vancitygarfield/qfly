export const heroPhotoFile = 'astana-cycling.webp';
export const heroPhotoSizes = '(max-width: 46rem) calc(100vw - 3.7rem), (max-width: 80rem) 45vw, 584px';

export function heroPhotoSources(assetPath) {
  const sizes = [480, 720, 1080].map(width => `${assetPath}astana-cycling-${width}.webp ${width}w`);
  return [...sizes, `${assetPath}${heroPhotoFile} 1448w`].join(', ');
}
