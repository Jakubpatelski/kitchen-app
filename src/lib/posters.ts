// The poster look: which object and colours each week, room or person gets.

export const OBJECTS = ['fork', 'whisk', 'tap', 'plates', 'sponge', 'glove', 'pan', 'bubbles', 'pot', 'brush', 'mug', 'bottle'] as const
export type ObjectName = (typeof OBJECTS)[number]

/** [background, ink] */
export type Colors = readonly [string, string]

const COLORS: Colors[] = [
  ['#a6e3c6', '#0b6b4b'],
  ['#ffb2d4', '#b3124f'],
  ['#ffd02e', '#2336d6'],
  ['#ff8fbd', '#d92a12'],
  ['#8fd3ff', '#1a2fc4'],
  ['#ffe14d', '#e2401b'],
  ['#ff7a45', '#5a1150'],
  ['#c9b3ff', '#4a1fb8'],
  ['#9be08f', '#0b5e3b'],
  ['#ffb39c', '#c22318'],
  ['#74d6d0', '#0c4f8a'],
  ['#f7a8e8', '#7a1390'],
]

/** Not printed yet: nobody has it, or it isn't paid. */
export const GREY: Colors = ['#cbc8cf', '#151015']

export const objectAt = (i: number): ObjectName => OBJECTS[i % OBJECTS.length]
export const colorsAt = (i: number): Colors => COLORS[i % COLORS.length]
