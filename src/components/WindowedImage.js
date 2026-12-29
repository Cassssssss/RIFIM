import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { drawSlice } from '../utils/density';
import { setNativeSize } from '../utils/nativeSize';
import { aroundIndex } from '../utils/imagePreloader';
import styles from './RadiologyViewer.module.css';

const AHEAD = 60; // coupes préparées autour de celle affichée

// Coupe redessinée à partir de ses densités, posée exactement sur le JPG.
// Comme le JPG, elle garde la coupe précédente à l'écran tant que la suivante n'est pas arrivée.
export default function WindowedImage({ store, folder, urls, index, window, transform, filter, onError }) {
  const canvasRef = useRef(null);
  const url = urls[index];
  const { center, width } = window;

  useLayoutEffect(() => {
    let current = true;
    const draw = (slice) => {
      const canvas = canvasRef.current;
      if (!current || !canvas) return;
      const image = drawSlice(slice, { center, width });
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      canvas.style.visibility = 'visible';
      setNativeSize(canvas);
    };
    const ready = store.peek(url);
    if (ready) draw(ready);
    else store.load(folder, url).then(draw, () => { if (current) onError(folder); });
    return () => { current = false; };
  }, [store, folder, url, center, width, onError]);

  useEffect(() => {
    store.preload(folder, aroundIndex(urls.length, index).slice(1, AHEAD).map(position => urls[position]));
  }, [store, folder, urls, index]);

  return <canvas ref={canvasRef} className={`${styles.image} ${styles.windowedImage}`} style={{ transform, filter }} aria-hidden="true" />;
}
