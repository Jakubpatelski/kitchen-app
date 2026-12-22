// The poster look: which object and colours each week, room or person gets.

export const OBJECTS = ['fork', 'whisk', 'tap', 'plates', 'sponge', 'glove', 'pan', 'bubbles', 'pot', 'brush', 'mug', 'bottle'] as const
export type ObjectName = (typeof OBJECTS)[number]

/** [background, ink] */
export type Colors = readonly [string, string]

const COLORS: Colors[] = [
  ['#a6e3c6', '#0b6b4b'],
  ['#f4b5d3', '#b3124f'],
  ['#f8d254', '#2336d6'],
  ['#ff8fbd', '#d92a12'],
  ['#9ed1fb', '#1a2fc4'],
  ['#fae268', '#e2401b'],
  ['#ee8152', '#5a1150'],
  ['#c9b3ff', '#4a1fb8'],
  ['#9be08f', '#0b5e3b'],
  ['#ffb39c', '#c22318'],
  ['#8cd4cf', '#234e86'],
  ['#f7a8e8', '#7a1390'],
]

/** Not printed yet: nobody has it, or it isn't paid. */
export const GREY: Colors = ['#cac8ce', '#151015']

export const objectAt = (i: number): ObjectName => OBJECTS[i % OBJECTS.length]
export const colorsAt = (i: number): Colors => COLORS[i % COLORS.length]
