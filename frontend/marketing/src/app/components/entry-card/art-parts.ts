// Compose motion in viewBox coordinates with the illustration's original
// transforms. Always start from the drawing, never from the previous frame.
export function artParts(svg: SVGSVGElement, selector: string) {
  return Array.from(svg.querySelectorAll(selector), element => {
    const base = element.getAttribute('transform');
    return (transform: string) => {
      if (transform) element.setAttribute('transform', base ? transform + ' ' + base : transform);
      else if (base) element.setAttribute('transform', base);
      else element.removeAttribute('transform');
    };
  });
}
