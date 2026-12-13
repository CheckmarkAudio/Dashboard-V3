import type { Stroke } from './model'

type Point = [number,number]

function distance(p:Point, a:Point, b:Point) {
  const x=b[0]-a[0], y=b[1]-a[1]
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y || 1)))
  return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)
}

function side(a:Point,b:Point,p:Point) {
  return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
}

// Test the entire swept path so fast drags also catch thin lines.
export function eraseStrokes(strokes:Stroke[], from:Point, to:Point, radius:number) {
  const kept=strokes.filter(({points,width}) => !points.some((b,i) => {
    const a=points[i-1] ?? b
    const reach=radius+width/2
    if (Math.max(a[0],b[0])+reach < Math.min(from[0],to[0]) ||
        Math.min(a[0],b[0])-reach > Math.max(from[0],to[0]) ||
        Math.max(a[1],b[1])+reach < Math.min(from[1],to[1]) ||
        Math.min(a[1],b[1])-reach > Math.max(from[1],to[1])) return false
    return (side(a,b,from)*side(a,b,to)<0 && side(from,to,a)*side(from,to,b)<0) ||
      Math.min(distance(a,from,to),distance(b,from,to),distance(from,a,b),distance(to,a,b))<=reach
  }))
  return kept.length===strokes.length ? strokes : kept
}
